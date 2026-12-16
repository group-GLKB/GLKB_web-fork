import axios from 'axios';

/**
 * The addresses the docs' examples call, filled in for the deployment showing them.
 *
 * A key made on dev.glkb.org exists only in dev's database, so dev's docs must send their
 * examples to dev's API, and glkb.org's to production's. The markdown writes
 * `{{API_BASE_URL}}` and `{{MCP_URL}}`. They are filled from the API base the app itself
 * calls (`axios.defaults.baseURL`, set by utils/axiosConfig.js from
 * REACT_APP_API_PROXY_TARGET). A prerender has no such base and gets production's.
 */
export const PRODUCTION_API_ROOT = 'https://backend.glkb.org/reorg-api';
export const PRODUCTION_MCP_URL = 'https://mcp.glkb.org/mcp';

export const apiRoot = (base = axios.defaults.baseURL) => String(base || PRODUCTION_API_ROOT).replace(/\/+$/, '');

export const docsPlaceholders = (base) => {
    const root = apiRoot(base);
    return {
        API_BASE_URL: `${root}/api/v1`,
        // Production's connector has its own host; every other backend serves it at <root>/mcp.
        MCP_URL: root === PRODUCTION_API_ROOT ? PRODUCTION_MCP_URL : `${root}/mcp`,
    };
};

export const fillDocsPlaceholders = (text, base) => {
    const values = docsPlaceholders(base);
    return String(text || '').replace(/\{\{(API_BASE_URL|MCP_URL)\}\}/g, (_, key) => values[key]);
};
