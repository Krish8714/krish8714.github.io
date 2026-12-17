import { getCollection } from 'astro:content';
import { SERIES, site } from '../series';

// llms.txt: a plain-text map of the site for AI assistants (https://llmstxt.org/)
export async function GET(context: { site: URL }) {
  const base = new URL(import.meta.env.BASE_URL, context.site).href.replace(/\/$/, '');
  const posts = await getCollection('posts');
  const lines: string[] = [
    `# ${site.brand}: Dynamics 365, Dataverse, Power Platform and Azure guides`,
    '',
    `> ${site.description} Written by ${site.name}, a Microsoft Certified Power Platform Solution Architect Expert and Agentic AI Business Solutions Architect Expert with 7 years on Dynamics 365 Customer Engagement projects. Company site: https://datris.tech/`,
    '',
  ];
  for (const s of SERIES) {
    const items = posts.filter(p => p.id.startsWith(s.slug + '/')).sort((a, b) => a.data.part - b.data.part);
    if (!items.length) continue;
    lines.push(`## ${s.title}`, '', `${s.tagline}`, '');
    for (const p of items) lines.push(`- [${p.data.title}](${base}/posts/${p.id}/): ${p.data.description}`);
    lines.push('');
  }
  lines.push('## Interactive tools',
    `- [Integration Playground](${base}/playground/): simulate Dataverse to Service Bus to Azure Functions with retries, dead-letters and idempotency`,
    `- [Security Playground](${base}/security-playground/): explore Dataverse security roles, access levels, teams, sharing and column security`,
    '- [Dataverse Health Check](https://datris.tech/tools.html): free read-only XrmToolBox tool that scores a Dataverse environment out of 100', '',
    '## Guides (paid PDFs)',
    '- [Dynamics 365 Interview Question Bank](https://datris.tech/interview-question-bank.html): 286 questions with model answers, ₹249',
    '- [Dynamics 365 Interview Prep Cheat Sheet](https://datris.tech/interview-cheat-sheet.html): 22 pages plus bonus pages, ₹49', '');
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
