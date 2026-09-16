const { getRecentMessages } = require("./conversation-repository");

const MAX_CONTEXT_ITEMS = 8;
const MAX_SOURCE_CHARACTERS = 1600;

function truncate(value, limit = 600) {
  const text = String(value || "").trim();
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function compactRows(rows, mapper) {
  return (rows || []).slice(0, MAX_CONTEXT_ITEMS).map(mapper);
}

async function buildProjectContext({ supabase, projectId, userId, conversationId }) {
  const projectRows = await supabase.select(`/rest/v1/projects?select=id,name,goal,status&id=eq.${encodeURIComponent(projectId)}&limit=1`);
  const project = projectRows?.[0];
  if (!project) {
    const error = new Error("프로젝트에 접근할 수 없습니다.");
    error.statusCode = 403;
    throw error;
  }

  const [memberRows, documentRows, featureSpecRows, taskRows, handoffRows, sourceRows, messages] = await Promise.all([
    supabase.select(`/rest/v1/project_members?select=access_level,project_role,responsibility&project_id=eq.${encodeURIComponent(projectId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`),
    supabase.select(`/rest/v1/documents?select=id,title,document_type,version,status,overview,user_flow,done_criteria&project_id=eq.${encodeURIComponent(projectId)}&document_type=eq.PRD&order=updated_at.desc&limit=1`),
    supabase.select(`/rest/v1/documents?select=id,title,document_type,version,status,overview,user_flow,done_criteria&project_id=eq.${encodeURIComponent(projectId)}&document_type=eq.${encodeURIComponent("기능정의서")}&order=updated_at.desc&limit=1`),
    supabase.select(`/rest/v1/tasks?select=*&project_id=eq.${encodeURIComponent(projectId)}&order=updated_at.desc&limit=${MAX_CONTEXT_ITEMS}`),
    supabase.select(`/rest/v1/handoffs?select=id,recipient_text,message,status,additional_work_count,estimated_effort,schedule_impact,updated_at&project_id=eq.${encodeURIComponent(projectId)}&order=updated_at.desc&limit=1`),
    supabase.select(`/rest/v1/project_sources?select=id,file_name,file_type,extracted_text,created_at&project_id=eq.${encodeURIComponent(projectId)}&order=created_at.desc&limit=3`),
    getRecentMessages({ supabase, conversationId, limit: 10 })
  ]);

  const document = documentRows?.[0] || null;
  const featureSpec = featureSpecRows?.[0] || null;
  const [requirementRows, reviewRows, featureSpecRequirementRows] = await Promise.all([
    document ?
      supabase.select(`/rest/v1/document_requirements?select=requirement_code,title,body,is_confirmed,sort_order&document_id=eq.${encodeURIComponent(document.id)}&order=sort_order.asc&limit=${MAX_CONTEXT_ITEMS}`) :
      Promise.resolve([]),
    document ?
      supabase.select(`/rest/v1/review_items?select=id,reviewer_role,target_code,title,reason,impact,suggestion,status,created_at&document_id=eq.${encodeURIComponent(document.id)}&order=created_at.desc&limit=${MAX_CONTEXT_ITEMS}`) :
      Promise.resolve([]),
    featureSpec ?
      supabase.select(`/rest/v1/document_requirements?select=requirement_code,title,body,is_confirmed,sort_order&document_id=eq.${encodeURIComponent(featureSpec.id)}&order=sort_order.asc&limit=${MAX_CONTEXT_ITEMS}`) :
      Promise.resolve([])
  ]);

  return {
    project: { name: project.name, goal: project.goal, status: project.status },
    user: memberRows?.[0] || null,
    latestDocument: document && {
      id: document.id,
      title: document.title,
      type: document.document_type,
      version: document.version,
      status: document.status,
      overview: truncate(document.overview),
      userFlow: truncate(document.user_flow),
      doneCriteria: truncate(document.done_criteria),
      requirements: compactRows(requirementRows, (item) => ({ code: item.requirement_code, title: item.title, body: truncate(item.body, 400), confirmed: item.is_confirmed }))
    },
    featureSpec: featureSpec && {
      id: featureSpec.id,
      title: featureSpec.title,
      type: featureSpec.document_type,
      version: featureSpec.version,
      status: featureSpec.status,
      overview: truncate(featureSpec.overview),
      userFlow: truncate(featureSpec.user_flow),
      doneCriteria: truncate(featureSpec.done_criteria),
      requirements: compactRows(featureSpecRequirementRows, (item) => ({ code: item.requirement_code, title: item.title, body: truncate(item.body, 400), confirmed: item.is_confirmed }))
    },
    tasks: compactRows(taskRows, (item) => ({ id: item.id, title: item.title, status: item.status, background: truncate(item.background, 300), dueAt: item.due_at, completionReview: item.completion_review || null })),
    reviews: compactRows(reviewRows, (item) => ({ id: item.id, role: item.reviewer_role, target: item.target_code, title: item.title, reason: truncate(item.reason, 300), impact: truncate(item.impact, 300), suggestion: truncate(item.suggestion, 300), status: item.status })),
    handoff: handoffRows?.[0] ? { id: handoffRows[0].id, recipient: handoffRows[0].recipient_text, message: truncate(handoffRows[0].message, 400), status: handoffRows[0].status, additionalWorkCount: handoffRows[0].additional_work_count, estimatedEffort: handoffRows[0].estimated_effort, scheduleImpact: handoffRows[0].schedule_impact } : null,
    sources: (sourceRows || []).map((item) => ({ id: item.id, name: item.file_name, type: item.file_type, excerpt: truncate(item.extracted_text, MAX_SOURCE_CHARACTERS) })),
    recentConversation: messages.map((item) => ({ role: item.role, body: truncate(item.body, 1200) }))
  };
}

module.exports = { buildProjectContext };
