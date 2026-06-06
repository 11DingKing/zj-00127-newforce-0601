const {
  getOverviewStats,
  getCapabilityHeatmap,
  getCollaborationNetwork,
  getStageDistribution,
  getMonthlyTrend,
  getCompanyPerformance,
  getFullAnalytics,
  getFulfillmentRateStats,
  getCreditDistribution,
  getAnomalyStats,
  getCreditRiskAnalytics,
} = require("../services/analyticsService");

const getOverview = async (req, res) => {
  try {
    const stats = await getOverviewStats();
    res.json({ stats });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching overview stats", error: error.message });
  }
};

const getHeatmap = async (req, res) => {
  try {
    const heatmap = await getCapabilityHeatmap();
    res.json({ heatmap });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching capability heatmap",
        error: error.message,
      });
  }
};

const getNetwork = async (req, res) => {
  try {
    const network = await getCollaborationNetwork();
    res.json({ network });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching collaboration network",
        error: error.message,
      });
  }
};

const getStageStats = async (req, res) => {
  try {
    const distribution = await getStageDistribution();
    res.json({ distribution });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching stage distribution",
        error: error.message,
      });
  }
};

const getTrend = async (req, res) => {
  try {
    const { months = 6 } = req.query;
    const trend = await getMonthlyTrend(Number(months));
    res.json({ trend });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching monthly trend", error: error.message });
  }
};

const getPerformance = async (req, res) => {
  try {
    const { companyId } = req.params;
    const performance = await getCompanyPerformance(companyId);
    res.json({ performance });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching company performance",
        error: error.message,
      });
  }
};

const getDashboard = async (req, res) => {
  try {
    const analytics = await getFullAnalytics();
    res.json({ analytics });
  } catch (error) {
    res
      .status(500)
      .json({ message: "Error fetching dashboard data", error: error.message });
  }
};

const getFulfillmentRate = async (req, res) => {
  try {
    const { months = 6 } = req.query;
    const stats = await getFulfillmentRateStats(Number(months));
    res.json({ stats });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching fulfillment rate stats",
        error: error.message,
      });
  }
};

const getCreditDist = async (req, res) => {
  try {
    const distribution = await getCreditDistribution();
    res.json({ distribution });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching credit distribution",
        error: error.message,
      });
  }
};

const getAnomalyStatistics = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const stats = await getAnomalyStats(Number(days));
    res.json({ stats });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching anomaly statistics",
        error: error.message,
      });
  }
};

const getCreditRisk = async (req, res) => {
  try {
    const analytics = await getCreditRiskAnalytics();
    res.json({ analytics });
  } catch (error) {
    res
      .status(500)
      .json({
        message: "Error fetching credit risk analytics",
        error: error.message,
      });
  }
};

module.exports = {
  getOverview,
  getHeatmap,
  getNetwork,
  getStageStats,
  getTrend,
  getPerformance,
  getDashboard,
  getFulfillmentRate,
  getCreditDist,
  getAnomalyStatistics,
  getCreditRisk,
};
