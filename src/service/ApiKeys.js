import axios from 'axios';

const API_BASE = '/api/v1/api-keys';

export const listApiKeys = async () => {
    const response = await axios.get(`${API_BASE}/all_keys`);
    return response.data;
};

export const createApiKey = async (name) => {
    const response = await axios.post(`${API_BASE}/create`, { name });
    return response.data;
};

export const updateApiKeyStatus = async (apiId, status) => {
    const response = await axios.post(`${API_BASE}/status`, {
        api_id: apiId,
        status,
    });
    return response.data;
};

export const updateApiKeyName = async (apiId, name) => {
    const response = await axios.post(`${API_BASE}/name`, {
        api_id: apiId,
        name,
    });
    return response.data;
};

export const deleteApiKey = async (apiId) => {
    const response = await axios.post(`${API_BASE}/delete`, { api_id: apiId });
    return response.data;
};

/**
 * A key's monthly spend cap, in US dollars (`POST /api/v1/api-keys/limit`). `null` removes it.
 * Returns the key's refreshed row, with `limit_usd`, `limit_reached` and `month_cost_usd`.
 */
export const setApiKeyLimit = async (apiId, limitUsd) => {
    const response = await axios.post(`${API_BASE}/limit`, {
        api_id: apiId,
        limit_usd: limitUsd,
    });
    return response.data;
};

export const getApiKeyUsage = async () => {
    const response = await axios.post(`${API_BASE}/usage`);
    return response.data;
};
