/**
 * The figure of each agent: colour, clothes and tool say the trade, the face is only a face.
 *
 * No two agents of a department have the same face. A number alone is the face (people.mjs) with the department's
 * clothes and tool; a list has its own. Only the 82 of 2026-12-25 have been approved, and they are kept as they are.
 */

/** Colour, clothes and tool that a department gives to who has none of their own. */
export const DEPARTMENTS = Object.freeze({
  core: { cloth: '#8a5a44', wear: 'cardigan', tool: 'bell' },
  pmo: { cloth: '#b98528', wear: 'cardigan', tool: 'board' },
  dev: { cloth: '#3f6d9e', wear: 'hoodie', tool: 'laptop' },
  security: { cloth: '#9a3f35', wear: 'uniform', tool: 'lock' },
  quality: { cloth: '#4e8062', wear: 'coat', tool: 'tubes' },
  research: { cloth: '#80568a', wear: 'scarf', tool: 'books' },
  ops: { cloth: '#3d7f86', wear: 'vest', tool: 'parcel' },
  legal: { cloth: '#45506f', wear: 'blazer', tool: 'scales' },
  growth: { cloth: '#b8614f', wear: 'stripes', tool: 'horn' },
  economics: { cloth: '#6f7a3c', wear: 'tie', tool: 'calc' },
  data: { cloth: '#4d6f8f', wear: 'coat', tool: 'chart' },
  ai: { cloth: '#69589a', wear: 'hoodie', tool: 'chart' },
  oss: { cloth: '#a0713a', wear: 'scarf', tool: 'horn' },
  business: { cloth: '#5d5d66', wear: 'blazer', tool: 'board' },
  accounting: { cloth: '#56704f', wear: 'vneck', tool: 'calc' },
  assurance: { cloth: '#6b5b4a', wear: 'vest', tool: 'target' },
  deals: { cloth: '#4a5c66', wear: 'tie', tool: 'folder' },
  marketing: { cloth: '#a65a7a', wear: 'stripes', tool: 'sketch' },
  people: { cloth: '#a3684c', wear: 'cardigan', tool: 'books' },
  platforms: { cloth: '#4a7a9a', wear: 'zip', tool: 'square' },
  risk: { cloth: '#8c5a3c', wear: 'coat', tool: 'shield' },
  sales: { cloth: '#7d6a3a', wear: 'blazer', tool: 'chart' },
  service: { cloth: '#4f7d74', wear: 'pockets', tool: 'bell' },
  tax: { cloth: '#5f5a78', wear: 'tie', tool: 'scales' },
  mobile: { cloth: '#3f6d9e', wear: 'zip', tool: 'square' },
  procurement: { cloth: '#6f7a3c', wear: 'vest', tool: 'parcel' },
  support: { cloth: '#3d7f86', wear: 'pockets', tool: 'bell' },
  sustainability: { cloth: '#4e8062', wear: 'vneck', tool: 'sketch' },
});

const PEOPLE = {
  core: { 'emberdoor-orchestrator': 15, 'memory-curator': 2, 'runbook-author': 17 },
  pmo: {
    'context-broker': [2, 'pockets', 'lens'], 'requirements-analyst': 0, 'roadmap-planner': 1, 'backlog-manager': 6, 'risk-manager': 8, 'tracker-operator': 4,
    'github-operator': 5, 'delivery-reporter': 15, 'flow-analyst': 9, 'scrum-facilitator': 10, 'slack-operator': 17, 'ux-architect': [3, 'stripes', 'sketch'],
  },
  dev: {
    'solution-architect': [1, 'braces', 'square'], 'python-engineer': 5, 'angular-engineer': 6, 'spring-engineer': 17, 'fastapi-engineer': 7, 'accessibility-engineer': 8, 'database-architect': 12, 'migration-engineer': 13,
    'persistence-engineer': 3, 'domain-modeler': 11, 'integration-architect': 10, 'protocol-engineer': 14, 'service-versioning-engineer': 18, 'frontend-performance-engineer': 15, 'typescript-engineer': 16, 'landscape-architect': 0, 'react-next-engineer': 2,
  },
  security: { 'appsec-reviewer': 9, 'security-architect': [11, 'zip', 'shield'], 'identity-engineer': 4, 'supply-chain-guardian': 8, 'alert-triager': 2 },
  quality: { 'test-strategist': [5, 'vneck', 'target'], 'e2e-engineer': 8, 'contract-tester': 10, 'performance-engineer': 4, 'observability-engineer': 11, 'sre-planner': 18, 'code-reviewer': 0 },
  research: { 'technical-writer': 10, 'docs-architect': 18, 'domain-researcher': 0, 'evidence-verifier': 9, 'tech-scout': 3, 'technology-strategist': 6 },
  ops: { 'release-engineer': 4, 'pipeline-engineer': 15, 'container-engineer': 16, 'kubernetes-engineer': 12, 'cloud-architect': 0, 'iac-engineer': 17 },
  legal: { 'privacy-engineer': [12, 'blazer', 'folder'], 'licence-analyst': 1, 'compliance-engine': 0, 'ai-governance-analyst': 11, 'accessibility-compliance-analyst': 14, 'entity-records-preparer': 4, 'contract-reviewer': 2 },
  growth: { 'positioning-strategist': 14, 'launch-strategist': 0, 'audience-builder': 9, 'collaborator-scout': 5, 'fundraising-strategist': 15, 'personal-brand-strategist': 10 },
  economics: { 'cost-engineer': 6, 'business-case-analyst': 10, 'finops-analyst': 3, 'ai-cost-controller': 13, 'funding-analyst': 11, 'treasury-analyst': 1 },
  data: { 'data-analyst': 16, 'ml-engineer': 9, 'model-evaluator': 10, 'mlops-engineer': 4 },
  ai: { 'agent-architect': 8, 'prompt-engineer': 14, 'rag-engineer': 11, 'llm-evaluator': 18 },
  oss: { 'community-manager': 17, 'issue-triager': 11, 'release-communicator': 15, 'governance-architect': 5 },
  business: { 'fleet-architect': 11, 'decision-steward': 13, 'evidence-grader': 14, 'process-analyst': 2, 'strategy-analyst': 5, 'integration-planner': 7, 'programme-assurer': 9 },
  accounting: { 'close-controller': 1, 'ledger-preparer': 7 },
  assurance: { 'audit-file-preparer': 0, 'controls-tester': 9, 'internal-audit-analyst': 12 },
  deals: { 'transaction-coordinator': 3 },
  marketing: { 'content-editor': 6, 'communications-lead': 1, 'marketing-planner': 3, 'media-analyst': 8, 'search-analyst': 10, 'social-manager': 12, 'tracking-architect': 15 },
  people: { 'capability-planner': 8 },
  platforms: { 'platform-configuration-engineer': 5, 'platform-fit-analyst': 13 },
  risk: { 'obligations-analyst': 10, 'resilience-planner': 15 },
  sales: { 'revenue-analyst': 16, 'pricing-analyst': 4 },
  service: { 'service-manager': 17 },
  tax: { 'tax-position-analyst': 18 },
  mobile: { 'mobile-engineer': 5 },
  procurement: { 'sourcing-analyst': 11 },
  support: { 'journey-designer': 0, 'support-analyst': 13 },
  sustainability: { 'sustainability-analyst': 14 },
};

const row = (department, own) => {
  const [look, wear, tool] = [own].flat();
  const usual = DEPARTMENTS[department];
  return Object.freeze({ department, look, cloth: usual.cloth, wear: wear ?? usual.wear, tool: tool ?? usual.tool });
};

/** Every agent that has a figure, by the name it has in its plugin, without the plugin. */
export const TRADES = Object.freeze(Object.fromEntries(Object.entries(PEOPLE).flatMap(([department, people]) => Object.entries(people).map(([agent, own]) => [agent, row(department, own)]))));

/** The figure of `plugin:agent` or `agent`, or null: an agent that is not told, or not drawn, gets no invented trade. */
export function tradeOf(agent) {
  const name = String(agent ?? '').split(':').at(-1);
  return Object.hasOwn(TRADES, name) ? TRADES[name] : null;
}
