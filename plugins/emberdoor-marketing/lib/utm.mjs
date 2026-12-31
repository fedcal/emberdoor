// The one place that says which campaign tags a link carries.
export const REQUIRED_TAGS = Object.freeze(['utm_source', 'utm_medium', 'utm_campaign']);
export const missingTags = (url) => REQUIRED_TAGS.filter((name) => !url.searchParams.get(name));
