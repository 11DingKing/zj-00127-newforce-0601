const CORE_CAPABILITIES = [
  "chip_design",
  "wafer_manufacturing",
  "special_materials",
  "packaging_testing",
  "equipment_manufacturing",
];

const CAPABILITY_NAMES = {
  chip_design: "芯片设计",
  wafer_manufacturing: "硅片制造",
  special_materials: "特种材料",
  packaging_testing: "封装测试",
  equipment_manufacturing: "装备制造",
};

const ORDER_STAGES = [
  "negotiation",
  "prototyping",
  "mass_production",
  "delivery",
  "completed",
  "terminated",
];

const STAGE_NAMES = {
  negotiation: "对接",
  prototyping: "打样",
  mass_production: "量产",
  delivery: "交付",
  completed: "完成",
  terminated: "终止",
};

const PROTOTYPE_RESULT = ["pass", "fail", "retry"];
const DELIVERY_STATUS = ["pending", "delivered", "accepted", "rejected"];

const DEFAULT_CREDIT_SCORE = 80;
const MAX_CREDIT_SCORE = 100;
const MIN_CREDIT_SCORE = 0;

const CREDIT_THRESHOLDS = {
  excellent: 90,
  good: 80,
  normal: 60,
  warning: 50,
  restricted: 40,
};

const CREDIT_LEVELS = ["excellent", "good", "normal", "warning", "restricted"];
const CREDIT_LEVEL_NAMES = {
  excellent: "优秀",
  good: "良好",
  normal: "一般",
  warning: "预警",
  restricted: "受限",
};

const RISK_STATUS = ["normal", "warning", "observation", "suspended"];
const RISK_STATUS_NAMES = {
  normal: "正常",
  warning: "风险预警",
  observation: "观察名单",
  suspended: "暂停撮合",
};

const ANOMALY_TYPES = [
  "prototype_repeated_fail",
  "production_overdue",
  "delivery_overdue",
  "acceptance_fail",
  "order_terminated",
];

const ANOMALY_TYPE_NAMES = {
  prototype_repeated_fail: "打样反复不达标",
  production_overdue: "量产逾期",
  delivery_overdue: "交付逾期",
  acceptance_fail: "验收不合格",
  order_terminated: "订单异常终止",
};

const ANOMALY_SEVERITY = ["minor", "major", "critical"];
const ANOMALY_SEVERITY_NAMES = {
  minor: "轻微",
  major: "严重",
  critical: "重大",
};

const ANOMALY_CREDIT_IMPACT = {
  prototype_repeated_fail: 5,
  production_overdue: 8,
  delivery_overdue: 6,
  acceptance_fail: 7,
  order_terminated: 10,
};

const EVALUATION_DIMENSIONS = ["quality", "timeliness", "cooperation"];
const EVALUATION_DIMENSION_NAMES = {
  quality: "交付质量",
  timeliness: "周期守时",
  cooperation: "配合度",
};

const EVALUATION_MIN_SCORE = 1;
const EVALUATION_MAX_SCORE = 5;

const ANOMALY_LIMITS = {
  warning: 2,
  observation: 4,
  suspended: 6,
};

const RESTRICT_NEW_ORDER_CREDIT = 60;
const CAPACITY_THRESHOLD = 0.9;

module.exports = {
  CORE_CAPABILITIES,
  CAPABILITY_NAMES,
  ORDER_STAGES,
  STAGE_NAMES,
  PROTOTYPE_RESULT,
  DELIVERY_STATUS,
  DEFAULT_CREDIT_SCORE,
  MAX_CREDIT_SCORE,
  MIN_CREDIT_SCORE,
  CREDIT_THRESHOLDS,
  CREDIT_LEVELS,
  CREDIT_LEVEL_NAMES,
  RISK_STATUS,
  RISK_STATUS_NAMES,
  ANOMALY_TYPES,
  ANOMALY_TYPE_NAMES,
  ANOMALY_SEVERITY,
  ANOMALY_SEVERITY_NAMES,
  ANOMALY_CREDIT_IMPACT,
  EVALUATION_DIMENSIONS,
  EVALUATION_DIMENSION_NAMES,
  EVALUATION_MIN_SCORE,
  EVALUATION_MAX_SCORE,
  ANOMALY_LIMITS,
  RESTRICT_NEW_ORDER_CREDIT,
  CAPACITY_THRESHOLD,
};
