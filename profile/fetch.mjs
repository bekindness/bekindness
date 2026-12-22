import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await (await import('node:fs/promises')).readFile(resolve(root, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub data fetch.');
  process.exit(0);
}

const query = `query Profile($login: String!) {
  user(login: $login) {
    name login avatarUrl followers { totalCount }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC) {
      totalCount
      nodes {
        languages(first: 10) {
          edges { size node { name } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      restrictedContributionsCount
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
    starredRepositories { totalCount }
  }
}`;

try {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: config.username } })
  });
  const payload = await response.json();
  if (!response.ok || payload.errors?.length || !payload.data?.user) {
    throw new Error(payload.errors?.map((error) => error.message).join('; ') || `HTTP ${response.status}`);
  }

  const user = payload.data.user;
  const days = user.contributionsCollection.contributionCalendar.weeks.flatMap((week) => week.contributionDays);
  const counts = user.contributionsCollection;
  const languageSizes = {};
  for (const repository of user.repositories.nodes) {
    for (const edge of repository.languages.edges) {
      languageSizes[edge.node.name] = (languageSizes[edge.node.name] ?? 0) + edge.size;
    }
  }
  const streaks = calculateStreaks(days);
  const data = {
    fetchedAt: new Date().toISOString(),
    sample: false,
    profile: { login: user.login, name: user.name, avatarUrl: user.avatarUrl, followers: user.followers.totalCount, repos: user.repositories.totalCount, stars: user.starredRepositories.totalCount },
    stats: { commits: counts.totalCommitContributions, prs: counts.totalPullRequestContributions, issues: counts.totalIssueContributions, stars: user.starredRepositories.totalCount, repos: user.repositories.totalCount },
    languages: languageSizes,
    contributions: { total: user.contributionsCollection.contributionCalendar.totalContributions, days, currentStreak: streaks.current, longestStreak: streaks.longest, longestStart: streaks.longestStart, longestEnd: streaks.longestEnd }
  };
  await mkdir(resolve(root, 'profile/data'), { recursive: true });
  await writeFile(resolve(root, 'profile/data/github.json'), JSON.stringify(data, null, 2));
  console.log(`Fetched GitHub data for ${user.login}.`);
} catch (error) {
  console.error(`GitHub data fetch failed: ${error.message}`);
  process.exitCode = 1;
}

function calculateStreaks(days) {
  let current = 0;
  for (let index = days.length - 1; index >= 0 && days[index].contributionCount > 0; index -= 1) current += 1;
  let longest = 0;
  let run = 0;
  let start = '';
  let end = '';
  for (const day of days) {
    if (day.contributionCount > 0) {
      run += 1;
      if (run > longest) {
        longest = run;
        end = day.date;
        start = days[days.indexOf(day) - run + 1]?.date ?? day.date;
      }
    } else run = 0;
  }
  return { current, longest, longestStart: start, longestEnd: end };
}
