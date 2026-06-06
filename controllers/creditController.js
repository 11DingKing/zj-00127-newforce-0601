const {
  createEvaluation,
  getCompanyCredit,
  getCompanyEvaluations,
  getOrderEvaluations,
  checkCanAcceptNewOrders,
  adjustCreditScore,
} = require("../services/creditService");

const createEvaluationHandler = async (req, res) => {
  try {
    const {
      orderId,
      evaluatorCompanyId,
      evaluatedCompanyId,
      role,
      dimensionScores,
      comment,
      tags,
      isAnonymous,
      operator,
    } = req.body;

    if (
      !orderId ||
      !evaluatorCompanyId ||
      !evaluatedCompanyId ||
      !role ||
      !dimensionScores
    ) {
      return res.status(400).json({
        message:
          "缺少必填字段: orderId, evaluatorCompanyId, evaluatedCompanyId, role, dimensionScores",
      });
    }

    const evaluation = await createEvaluation({
      orderId,
      evaluatorCompanyId,
      evaluatedCompanyId,
      role,
      dimensionScores,
      comment,
      tags,
      isAnonymous,
      operator,
    });

    res.status(201).json({
      message: "评价创建成功",
      evaluation,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const getCompanyCreditHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const credit = await getCompanyCredit(companyId);
    res.json({ credit });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getCompanyEvaluationsHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { role, page = 1, limit = 20 } = req.query;
    const result = await getCompanyEvaluations(
      companyId,
      role,
      Number(page),
      Number(limit),
    );
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOrderEvaluationsHandler = async (req, res) => {
  try {
    const { orderId } = req.params;
    const evaluations = await getOrderEvaluations(orderId);
    res.json({ evaluations });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const checkCanAcceptNewOrdersHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const result = await checkCanAcceptNewOrders(companyId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const adjustCreditScoreHandler = async (req, res) => {
  try {
    const { companyId } = req.params;
    const { adjustment, reason, operator } = req.body;

    if (adjustment === undefined || adjustment === null) {
      return res.status(400).json({ message: "adjustment 是必填字段" });
    }

    const credit = await adjustCreditScore(
      companyId,
      Number(adjustment),
      reason || "管理员手动调整",
      operator || "admin",
    );

    res.json({
      message: "信用分调整成功",
      credit,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  createEvaluationHandler,
  getCompanyCreditHandler,
  getCompanyEvaluationsHandler,
  getOrderEvaluationsHandler,
  checkCanAcceptNewOrdersHandler,
  adjustCreditScoreHandler,
};
