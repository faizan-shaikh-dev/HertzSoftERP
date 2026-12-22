import api from '@/lib/api';

export const domainHostingService = {
  getRecords: async (params = {}) => {
    const response = await api.get('/domains-hosting', { params });
    return response.data;
  },

  getAlerts: async () => {
    const response = await api.get('/domains-hosting/alerts');
    return response.data;
  },

  getRecordById: async (id) => {
    const response = await api.get(`/domains-hosting/${id}`);
    return response.data;
  },

  createRecord: async (payload) => {
    const response = await api.post('/domains-hosting', payload);
    return response.data;
  },

  generateInvoice: async (id, payload = {}) => {
    const response = await api.post(`/domains-hosting/${id}/invoices`, payload);
    return response.data;
  },

  updateRecord: async (id, payload) => {
    const response = await api.put(`/domains-hosting/${id}`, payload);
    return response.data;
  },

  renewRecord: async (id, payload = {}) => {
    const response = await api.post(`/domains-hosting/${id}/renew`, payload);
    return response.data;
  },

  notifyClient: async (id, payload = {}) => {
    const response = await api.post(`/domains-hosting/${id}/notify-client`, payload);
    return response.data;
  },

  deleteRecord: async (id) => {
    const response = await api.delete(`/domains-hosting/${id}`);
    return response.data;
  },

  runAlertScan: async () => {
    const response = await api.post('/domains-hosting/run-alerts');
    return response.data;
  }
};

export default domainHostingService;
