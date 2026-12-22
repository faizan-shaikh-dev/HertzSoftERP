import * as domainHostingService from '../services/domainHosting.service.js';

export const getRecords = async (req, res, next) => {
  try {
    const { client_id, project_id, ownership, alert_filter, search } = req.query;
    const records = await domainHostingService.getDomainHostingRecords({
      client_id,
      project_id,
      ownership,
      alert_filter,
      search
    });
    res.status(200).json({ success: true, count: records.length, data: records });
  } catch (error) {
    next(error);
  }
};

export const getAlerts = async (req, res, next) => {
  try {
    const summary = await domainHostingService.getMaintenanceAlerts();
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
};

export const getRecordById = async (req, res, next) => {
  try {
    const record = await domainHostingService.getDomainHostingById(req.params.id);
    res.status(200).json({ success: true, data: record });
  } catch (error) {
    next(error);
  }
};

export const createRecord = async (req, res, next) => {
  try {
    const { client_id, domain_name } = req.body;
    if (!client_id || !domain_name || !String(domain_name).trim()) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'client_id and domain_name are required fields'
        }
      });
    }
    const created = await domainHostingService.createDomainHostingRecord(req.body, req.user?.id);
    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
};

export const createInvoice = async (req, res, next) => {
  try {
    const invoice = await domainHostingService.createDomainHostingInvoice(
      req.params.id,
      req.body || {},
      req.user?.id
    );
    res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    next(error);
  }
};

export const updateRecord = async (req, res, next) => {
  try {
    const updated = await domainHostingService.updateDomainHostingRecord(req.params.id, req.body);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};

export const renewRecord = async (req, res, next) => {
  try {
    const renewed = await domainHostingService.renewDomainHostingRecord(
      req.params.id,
      req.body || {},
      req.user?.id
    );
    res.status(200).json({ success: true, data: renewed });
  } catch (error) {
    next(error);
  }
};

export const notifyClient = async (req, res, next) => {
  try {
    const result = await domainHostingService.notifyClientForRecord(
      req.params.id,
      req.body || {},
      req.user?.id
    );
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const deleteRecord = async (req, res, next) => {
  try {
    const result = await domainHostingService.deleteDomainHostingRecord(req.params.id);
    res.status(200).json({ success: true, message: result.message });
  } catch (error) {
    next(error);
  }
};

export const triggerAlertScan = async (req, res, next) => {
  try {
    const summary = await domainHostingService.runDailyMaintenanceAlertScan();
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
};

