import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_PATH = path.join(DATA_DIR, 'profile-data.json');
const AVATAR_PATH = path.join(__dirname, 'avatar.png');

const GRAPHQL_QUERY = `
query ($login: String!) {
  user(login: $login) {
    login
    name
    avatarUrl(size: 256)
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: {field: UPDATED_AT, direction: DESC}) {
      totalCount
      nodes {
        name
        description
        url
        stargazerCount
        forkCount
        updatedAt
        primaryLanguage {
          name
          color
        }
        languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
        repositoryTopics(first: 6) {
          nodes {
            topic {
              name
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

function computeStreaks(weeks) {
  const days = [];
  for (const week of weeks) {
    for (const day of week.contributionDays) {
      days.push(day);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longestStreak = 0;
  let running = 0;
  for (const day of days) {
    if (day.contributionCount > 0) {
      running += 1;
      if (running > longestStreak) longestStreak = running;
    } else {
      running = 0;
    }
  }

  let currentStreak = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    const isLastDay = i === days.length - 1;
    if (days[i].contributionCount > 0) {
      currentStreak += 1;
    } else if (isLastDay) {
      // Today might have 0 commits yet while yesterday was active
      continue;
    } else {
      break;
    }
  }

  return { currentStreak, longestStreak };
}

function buildSampleCalendar() {
  const weeks = [];
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7 + 1);
  // Align start to Sunday
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
  let totalContributions = 0;
  const cursor = new Date(start);

  for (let w = 0; w < 53; w += 1) {
    const contributionDays = [];
    for (let d = 0; d < 7; d += 1) {
      const seed = (w * 13 + d * 7 + (w % 5) * 3) % 17;
      const count = seed < 6 ? 0 : seed < 10 ? 2 : seed < 14 ? 5 : seed < 16 ? 9 : 14;
      const levelIdx = count === 0 ? 0 : count <= 2 ? 1 : count <= 5 ? 2 : count <= 9 ? 3 : 4;
      totalContributions += count;
      contributionDays.push({
        date: cursor.toISOString().slice(0, 10),
        contributionCount: count,
        contributionLevel: levels[levelIdx]
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push({ contributionDays });
  }

  return { totalContributions, weeks };
}

function computeLanguageDistribution(repos) {
  const totals = new Map();
  let grandTotal = 0;

  for (const repo of repos) {
    if (repo.languages?.edges?.length) {
      for (const edge of repo.languages.edges) {
        const name = edge.node.name;
        const size = edge.size || 0;
        totals.set(name, (totals.get(name) || 0) + size);
        grandTotal += size;
      }
    } else if (repo.primaryLanguage?.name || repo.language) {
      const name = repo.primaryLanguage?.name || repo.language;
      totals.set(name, (totals.get(name) || 0) + 1);
      grandTotal += 1;
    }
  }

  if (grandTotal === 0) return [];

  return [...totals.entries()]
    .map(([name, bytes]) => ({
      name,
      bytes,
      percentage: Number(((bytes / grandTotal) * 100).toFixed(1))
    }))
    .sort((a, b) => b.bytes - a.bytes);
}

async function downloadAvatar(url) {
  if (!url) return false;
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const buffer = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(AVATAR_PATH, buffer);
    return true;
  } catch {
    return false;
  }
}

async function fetchWithGraphQL(username, token) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'sazzitt-profile-cards'
    },
    body: JSON.stringify({
      query: GRAPHQL_QUERY,
      variables: { login: username }
    })
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL API failed with HTTP ${res.status}`);
  }

  const payload = await res.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${payload.errors.map((e) => e.message).join('; ')}`);
  }

  const user = payload.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found via GraphQL`);
  }

  const repos = user.repositories?.nodes || [];
  const totalStars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const calendar = user.contributionsCollection.contributionCalendar;
  const streaks = computeStreaks(calendar.weeks);
  const hasAvatar = await downloadAvatar(user.avatarUrl);

  return {
    generatedAt: new Date().toISOString(),
    dataSource: 'github-graphql',
    isSampleData: false,
    sampleNotice: null,
    user: {
      login: user.login,
      name: user.name || user.login,
      hasAvatar
    },
    stats: {
      commits:
        user.contributionsCollection.totalCommitContributions +
        user.contributionsCollection.restrictedContributionsCount,
      pullRequests: user.contributionsCollection.totalPullRequestContributions,
      issues: user.contributionsCollection.totalIssueContributions,
      stars: totalStars,
      repositories: user.repositories.totalCount
    },
    languages: computeLanguageDistribution(repos),
    contributions: {
      totalContributions: calendar.totalContributions,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      weeks: calendar.weeks
    },
    repositories: repos.map((r) => ({
      name: r.name,
      description: r.description,
      url: r.url,
      stars: r.stargazerCount,
      forks: r.forkCount,
      language: r.primaryLanguage?.name || null,
      topics: (r.repositoryTopics?.nodes || []).map((t) => t.topic.name),
      languages: (r.languages?.edges || []).map((e) => e.node.name)
    }))
  };
}

async function fetchPublicRestFallback(username, config) {
  let repos = [];
  let userMeta = null;

  try {
    const [uRes, rRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, {
        headers: { 'User-Agent': 'sazzitt-profile-cards' }
      }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=updated`, {
        headers: { 'User-Agent': 'sazzitt-profile-cards' }
      })
    ]);

    if (uRes.ok) userMeta = await uRes.json();
    if (rRes.ok) {
      const rawRepos = await rRes.json();
      if (Array.isArray(rawRepos)) {
        repos = rawRepos.filter((r) => !r.fork);
      }
    }
  } catch {
    // Offline fallback handled cleanly below
  }

  const hasAvatar = await downloadAvatar(userMeta?.avatar_url);
  const sampleCalendar = buildSampleCalendar();
  const streaks = computeStreaks(sampleCalendar.weeks);

  const repoList =
    repos.length > 0
      ? repos.map((r) => ({
          name: r.name,
          description: r.description,
          url: r.html_url,
          stars: r.stargazers_count || 0,
          forks: r.forks_count || 0,
          language: r.language || null,
          topics: r.topics || [],
          languages: r.language ? [r.language] : []
        }))
      : config.projects.map((p) => ({
          name: p.repo,
          description: p.description,
          url: p.url,
          stars: 0,
          forks: 0,
          language: p.language,
          topics: [],
          languages: p.language ? [p.language] : []
        }));

  const realStars = repos.length > 0 ? repos.reduce((s, r) => s + (r.stargazers_count || 0), 0) : null;
  const realRepos = userMeta?.public_repos ?? (repos.length > 0 ? repos.length : null);

  return {
    generatedAt: new Date().toISOString(),
    dataSource: repos.length > 0 ? 'sample-graphql-with-public-rest' : 'sample-local',
    isSampleData: true,
    sampleNotice: 'SAMPLE DATA (no GITHUB_TOKEN)',
    user: {
      login: userMeta?.login || username,
      name: userMeta?.name || config.profile.name,
      hasAvatar
    },
    stats: {
      commits: 412,
      pullRequests: 28,
      issues: 14,
      stars: realStars ?? 2,
      repositories: realRepos ?? repoList.length
    },
    languages: computeLanguageDistribution(repoList),
    contributions: {
      totalContributions: sampleCalendar.totalContributions,
      currentStreak: streaks.currentStreak,
      longestStreak: streaks.longestStreak,
      weeks: sampleCalendar.weeks
    },
    repositories: repoList
  };
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = config.profile.username;
  const token = process.env.GITHUB_TOKEN;

  let data;
  if (token && token.trim().length > 0) {
    console.log(`Fetching live GitHub GraphQL data for "${username}"...`);
    data = await fetchWithGraphQL(username, token.trim());
  } else {
    console.log(`No GITHUB_TOKEN found; generating clearly labelled sample data for "${username}"...`);
    data = await fetchPublicRestFallback(username, config);
  }

  await fs.writeFile(DATA_PATH, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${path.relative(ROOT_DIR, DATA_PATH)} (source: ${data.dataSource}, sample: ${data.isSampleData})`);
}

main().catch((err) => {
  console.error('fetch.mjs failed:', err.message);
  process.exitCode = 1;
});
