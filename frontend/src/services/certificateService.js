import api from '@/lib/api';

export const certificateService = {
  // 1. Get all issued certificates & offer letters
  getCertificates: async (params = {}) => {
    const response = await api.get('/certificates', { params });
    // Expected response format: { success: true, count: number, data: Certificate[] }
    return response.data;
  },

  // 2. Get single certificate details by ID
  getCertificateById: async (id) => {
    const response = await api.get(`/certificates/${id}`);
    return response.data;
  },

  // 3. Issue a new Certificate or Offer Letter
  issueCertificate: async (data) => {
    const response = await api.post('/certificates', data);
    return response.data;
  },

  // Update an issued document while keeping its original verification number.
  updateCertificate: async (id, data) => {
    const response = await api.put(`/certificates/${id}`, data);
    return response.data;
  },

  // 4. Public certificate verification by certificate number
  verifyCertificate: async (serialNo) => {
    const response = await api.get(`/certificates/verify/${serialNo}`);
    return response.data;
  },

  // 5. Fetch the printable HTML through the authenticated API client
  getCertificatePreview: async (id) => {
    const response = await api.get(`/certificates/${id}/preview`, { responseType: 'text' });
    return response.data;
  },

  // Download a branded digital PDF (separate from printing on physical letterhead).
  downloadCertificatePdf: async (id, letterhead = 'with') => {
    const response = await api.get(`/certificates/${id}/pdf`, {
      params: { letterhead },
      responseType: 'blob'
    });
    return response.data;
  },

  // Send the issued HR document with its generated PDF attached
  sendCertificateEmail: async (id) => {
    const response = await api.post(`/certificates/${id}/email`);
    return response.data;
  },

  // 6. Delete an Issued Certificate or Document
  deleteCertificate: async (id) => {
    const response = await api.delete(`/certificates/${id}`);
    return response.data;
  }
};

export default certificateService;
