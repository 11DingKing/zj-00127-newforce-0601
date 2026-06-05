const CORE_CAPABILITIES = [
  'chip_design',
  'wafer_manufacturing',
  'special_materials',
  'packaging_testing',
  'equipment_manufacturing'
];

const CAPABILITY_NAMES = {
  chip_design: '芯片设计',
  wafer_manufacturing: '硅片制造',
  special_materials: '特种材料',
  packaging_testing: '封装测试',
  equipment_manufacturing: '装备制造'
};

const ORDER_STAGES = [
  'negotiation',
  'prototyping',
  'mass_production',
  'delivery',
  'completed',
  'terminated'
];

const STAGE_NAMES = {
  negotiation: '对接',
  prototyping: '打样',
  mass_production: '量产',
  delivery: '交付',
  completed: '完成',
  terminated: '终止'
};

const PROTOTYPE_RESULT = ['pass', 'fail', 'retry'];
const DELIVERY_STATUS = ['pending', 'delivered', 'accepted', 'rejected'];

module.exports = {
  CORE_CAPABILITIES,
  CAPABILITY_NAMES,
  ORDER_STAGES,
  STAGE_NAMES,
  PROTOTYPE_RESULT,
  DELIVERY_STATUS
};
