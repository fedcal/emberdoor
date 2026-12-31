/**
 * The agents each of our plugins ships, without the product name: the closed list that tells the
 * memory folder of one of them (`<plugin>-<agent>`) from the folder of an agent of the person's own
 * with a similar name. A list and not a look at the disk, because a plugin that is not installed any
 * more may have left its memory. test/migrate-safety.test.mjs compares it with the plugins.
 */
import { PRODUCT_NAMES } from './names.mjs';

export const OWN_AGENTS = Object.freeze({
  accounting: [
    'close-controller', 'ledger-preparer', 'statements-preparer',
  ],
  ai: [
    'agent-architect', 'llm-evaluator', 'prompt-engineer', 'rag-engineer',
  ],
  assurance: [
    'audit-file-preparer', 'controls-tester', 'internal-audit-analyst',
  ],
  business: [
    'decision-steward', 'engagement-lead', 'engagement-quality-reviewer', 'evidence-grader', 'fleet-architect',
    'integration-planner', 'process-analyst', 'programme-assurer', 'strategy-analyst',
  ],
  core: [
    'context-broker', 'memory-curator', 'orchestrator', 'runbook-author',
  ],
  data: [
    'data-analyst', 'ml-engineer', 'mlops-engineer', 'model-evaluator',
  ],
  deals: [
    'diligence-analyst', 'transaction-coordinator', 'valuation-modeler',
  ],
  dev: [
    'accessibility-engineer', 'angular-engineer', 'appsec-reviewer', 'database-architect', 'domain-modeler',
    'fastapi-engineer', 'frontend-performance-engineer', 'identity-engineer', 'integration-architect',
    'landscape-architect', 'migration-engineer', 'persistence-engineer', 'protocol-engineer', 'python-engineer', 'react-next-engineer',
    'security-architect', 'service-versioning-engineer', 'solution-architect', 'spring-engineer',
    'supply-chain-guardian', 'typescript-engineer', 'ux-architect',
  ],
  economics: [
    'ai-cost-controller', 'business-case-analyst', 'cost-engineer', 'finops-analyst', 'funding-analyst',
    'grant-reporting-preparer', 'treasury-analyst',
  ],
  growth: [
    'audience-builder', 'collaborator-scout', 'fundraising-strategist', 'launch-strategist',
    'personal-brand-strategist', 'positioning-strategist',
  ],
  legal: [
    'accessibility-compliance-analyst', 'ai-governance-analyst', 'compliance-engine', 'contract-reviewer',
    'entity-records-preparer', 'licence-analyst', 'privacy-engineer',
  ],
  marketing: [
    'communications-lead', 'content-editor', 'marketing-planner', 'media-analyst', 'search-analyst',
    'social-manager', 'tracking-architect',
  ],
  mobile: [
    'mobile-engineer',
  ],
  ops: [
    'cloud-architect', 'container-engineer', 'iac-engineer', 'kubernetes-engineer', 'pipeline-engineer',
    'release-engineer',
  ],
  oss: [
    'community-manager', 'governance-architect', 'issue-triager', 'release-communicator',
  ],
  people: [
    'capability-planner',
  ],
  platforms: [
    'platform-configuration-engineer', 'platform-fit-analyst',
  ],
  pmo: [
    'backlog-manager', 'delivery-reporter', 'flow-analyst', 'github-operator', 'requirements-analyst',
    'risk-manager', 'roadmap-planner', 'scrum-facilitator', 'slack-operator', 'tracker-operator',
  ],
  procurement: [
    'sourcing-analyst',
  ],
  quality: [
    'contract-tester', 'e2e-engineer', 'observability-engineer', 'performance-engineer', 'sre-planner',
    'test-strategist',
  ],
  research: [
    'docs-architect', 'domain-researcher', 'evidence-verifier', 'tech-scout', 'technical-writer',
    'technology-strategist',
  ],
  risk: [
    'investigation-analyst', 'obligations-analyst', 'quantitative-model-reviewer', 'resilience-planner',
  ],
  sales: [
    'pricing-analyst', 'revenue-analyst',
  ],
  security: [
    'alert-triager',
  ],
  service: [
    'service-manager',
  ],
  support: [
    'journey-designer', 'support-analyst',
  ],
  sustainability: [
    'sustainability-analyst',
  ],
  tax: [
    'tax-compliance-preparer', 'tax-position-analyst',
  ],
  workflow: [
    'code-reviewer',
  ],
});

/** Is `folder` the memory folder of an agent we ship, under any of our names? */
export function isOwnMemory(folder) {
  return PRODUCT_NAMES.some((n) => Object.entries(OWN_AGENTS).some(([plugin, agents]) => {
    const start = `${n}-${plugin}-`;
    if (!String(folder).startsWith(start)) return false;
    const agent = String(folder).slice(start.length);
    // An agent may carry the product name in its own.
    return agents.some((a) => agent === a || PRODUCT_NAMES.some((p) => agent === `${p}-${a}`));
  }));
}
