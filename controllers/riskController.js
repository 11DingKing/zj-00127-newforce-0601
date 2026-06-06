const {
  recordAnomaly,
  resolveAnomaly,
  getCompanyAnomalies,
  getOrderAnomalies,
  getObservationList,
  removeFromObservation,
  detectAndRecordAnomalies,
} = require("../services/riskService");

const recordAnomalyHandler = async (req, res) => {
  try {
    const {
      orderId,
      companyId,
      anomalyType,
      description,
      severity,
      stage,
      evidence,
      detectedBy,
      relatedBatchNumber,
      relatedPrototypeNumber,
    } = req.body;

    if (!orderId || !companyId || !anomalyType) {
      return res.status(400).json({
        message: "缺少必填字段: orderId, companyId, anomalyType",
      });
    }

    const anomaly = await recordAnomaly({
      orderId,
      companyId,
      anomalyType,
      description,
      severity,
      stage,
      evidence,
      detectedBy,
      relatedBatchNumber,
      relatedPrototypeNumber,
    });

    res.status(201).json({
      message: "履约异常记录成功",
      anomaly,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const resolveAnomalyHandler = async (req, res) => {
  try {
    const { anomalyId } = req.params;
    const { resolutionNote, resolvedBy } = req.body;
    const anomaly = await resolveAnomaly(
      anomalyId,
      resolutionNote,
      resolvedBy || "admin",
    );
    res.json({
      message: "异常已处理",
      anomaly,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const getCompanyAnomaliesHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { isResolved, page = 1, limit = 20 } = req.query;

    const options = {
      page: Number(page),
      limit: Number(limit),
    };
    if (isResolved !== undefined && isResolved !== null) {
      options.isResolved = isResolved === "true" || isResolved === true;
    }

    const result = await getCompanyAnomalies(companyId, options);
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOrderAnomaliesHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const anomalies = await getOrderAnomalies(orderId);
    res.json({ anomalies });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getObservationListHandler = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const result = await getObservationList(Number(page), Number(limit));
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const removeFromObservationHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { reason, operator } = req.body;
    const credit = await removeFromObservation(
      companyId,
      reason || "管理员手动解除",
      operator || "admin",
    );
    res.json({
      message: "已从观察名单移除/恢复撮合资格",
      credit,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const runAnomalyDetectionHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { event, reason, batchNumber } = req.body;
    const anomalies = await detectAndRecordAnomalies(orderId, {
      event,
      reason,
      batchNumber,
    });
    res.json({
      message: `异常检测完成，发现并记录 ${anomalies.length} 条异常`,
      detectedAnomalies: anomalies,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  recordAnomalyHandler,
  resolveAnomalyHandler,
  getCompanyAnomaliesHandler,
  getOrderAnomaliesHandler,
  getObservationListHandler,
  removeFromObservationHandler,
  runAnomalyDetectionHandler,
};
