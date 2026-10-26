// Cloudflare PagesのBuild commandからデプロイ先URLを通知する。
// 環境変数と設定手順: docs/deployment.md「Discord 通知」。

import { execSync } from 'node:child_process';

const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
if (!webhookUrl) {
  console.error('DISCORD_WEBHOOK_URL が未設定のため通知をスキップします。');
  process.exit(0);
}

const previewUrl = process.env.CF_PAGES_URL ?? '(unknown)';
const branch = process.env.CF_PAGES_BRANCH ?? '(unknown)';
const commitSha = process.env.CF_PAGES_COMMIT_SHA ?? '';
const productionBranch = process.env.PRODUCTION_BRANCH ?? 'main';
const productionUrl = process.env.PRODUCTION_URL ?? previewUrl;

// git remote から GitHub のリポジトリ URL を推測する（取れなければリンクを省略）
function repoWebUrl() {
  try {
    const remote = execSync('git config --get remote.origin.url', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const matched = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
    return matched ? `https://github.com/${matched[1]}` : '';
  } catch {
    return '';
  }
}

const shortSha = commitSha ? commitSha.slice(0, 7) : 'unknown';
const repoUrl = commitSha ? repoWebUrl() : '';
const commitLine = repoUrl
  ? `[\`${shortSha}\`](${repoUrl}/commit/${commitSha})`
  : `\`${shortSha}\``;

const isProduction = branch === productionBranch;
const embed = isProduction
  ? {
      title: '🚀 Production Deployment',
      description: `**Production URL**: ${productionUrl}\n\n${commitLine}`,
      color: 0x2ecc71,
      timestamp: new Date().toISOString(),
    }
  : {
      title: `📢 Preview Deployment: \`${branch}\``,
      description: `**Preview URL**: ${previewUrl}\n\n${commitLine}`,
      color: 0x3498db,
      timestamp: new Date().toISOString(),
    };

try {
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ embeds: [embed] }),
  });
  if (!res.ok) {
    throw new Error(`${res.status} ${await res.text()}`);
  }
  console.log(
    `✅ Discord に通知しました: ${isProduction ? productionUrl : previewUrl}`
  );
} catch (err) {
  // 通知の失敗でビルドを落とさない
  console.error('Discord Webhook の送信に失敗しました:', err);
}
