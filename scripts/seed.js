require("dotenv").config();
const mongoose = require("mongoose");
const Company = require("../models/Company");
const Requirement = require("../models/Requirement");
const CollaborationOrder = require("../models/CollaborationOrder");
const CollaborationIntent = require("../models/CollaborationIntent");
const { generateOrderNumber } = require("../services/orderService");

const companies = [
  {
    name: "经开区芯创微电子有限公司",
    shortName: "芯创微",
    industry: "半导体",
    description:
      "专注于高端AI芯片和嵌入式处理器设计，拥有先进的SoC设计能力和完善的验证流程",
    contactPerson: "张伟",
    contactPhone: "13800138001",
    email: "zhangwei@xinchuang.com",
    address: "经开区创业大道88号集成电路产业园A座",
    capabilities: [
      {
        type: "chip_design",
        description: "AI芯片、嵌入式处理器、SoC设计",
        capacity: 50,
        unit: "款/年",
      },
    ],
    totalOrdersReceived: 15,
    totalOrdersCompleted: 12,
  },
  {
    name: "经开区晶芯硅片制造有限公司",
    shortName: "晶芯硅",
    industry: "半导体制造",
    description: "拥有12英寸晶圆生产线，提供成熟制程和先进制程的硅片制造服务",
    contactPerson: "李明",
    contactPhone: "13800138002",
    email: "liming@jingxin.com",
    address: "经开区智造路66号半导体制造园",
    capabilities: [
      {
        type: "wafer_manufacturing",
        description: "12英寸晶圆、8英寸晶圆、特殊工艺",
        capacity: 100000,
        unit: "片/月",
      },
    ],
    totalOrdersReceived: 28,
    totalOrdersCompleted: 25,
  },
  {
    name: "经开区华创特种材料有限公司",
    shortName: "华创材料",
    industry: "新材料",
    description: "专业生产半导体级特种材料，包括光刻胶、电子特气、高纯化学品等",
    contactPerson: "王芳",
    contactPhone: "13800138003",
    email: "wangfang@huachuang.com",
    address: "经开区新材料产业园B区",
    capabilities: [
      {
        type: "special_materials",
        description: "光刻胶、电子特气、高纯化学品、封装材料",
        capacity: 5000,
        unit: "吨/年",
      },
    ],
    totalOrdersReceived: 42,
    totalOrdersCompleted: 38,
  },
  {
    name: "经开区封测科技有限公司",
    shortName: "封测科技",
    industry: "半导体封测",
    description: "提供高端芯片封装和测试服务，包括先进封装、SiP、3D堆叠等技术",
    contactPerson: "赵强",
    contactPhone: "13800138004",
    email: "zhaoqiang@fengce.com",
    address: "经开区封测产业园1号楼",
    capabilities: [
      {
        type: "packaging_testing",
        description: "先进封装、SiP封装、3D堆叠、芯片测试",
        capacity: 20000000,
        unit: "颗/月",
      },
    ],
    totalOrdersReceived: 35,
    totalOrdersCompleted: 30,
  },
  {
    name: "经开区智科装备制造有限公司",
    shortName: "智科装备",
    industry: "高端装备",
    description: "研发制造半导体生产设备，包括光刻机、刻蚀机、镀膜设备等",
    contactPerson: "刘洋",
    contactPhone: "13800138005",
    email: "liuyang@zhike.com",
    address: "经开区装备制造产业园",
    capabilities: [
      {
        type: "equipment_manufacturing",
        description: "半导体设备、光刻机、刻蚀机、检测设备",
        capacity: 120,
        unit: "台/年",
      },
    ],
    totalOrdersReceived: 8,
    totalOrdersCompleted: 6,
  },
  {
    name: "经开区联芯科技有限公司",
    shortName: "联芯科技",
    industry: "半导体",
    description: "面向物联网和汽车电子领域的芯片设计公司，专注于低功耗设计",
    contactPerson: "陈静",
    contactPhone: "13800138006",
    email: "chenjing@lianxin.com",
    address: "经开区创业大道88号集成电路产业园B座",
    capabilities: [
      {
        type: "chip_design",
        description: "IoT芯片、汽车电子、低功耗MCU",
        capacity: 30,
        unit: "款/年",
      },
    ],
    totalOrdersReceived: 20,
    totalOrdersCompleted: 18,
  },
  {
    name: "经开区润晶半导体有限公司",
    shortName: "润晶半导",
    industry: "半导体制造",
    description: "专注于特色工艺晶圆制造，提供功率器件、模拟芯片的代工服务",
    contactPerson: "周涛",
    contactPhone: "13800138007",
    email: "zhoutao@runjing.com",
    address: "经开区智造路66号半导体制造园二期",
    capabilities: [
      {
        type: "wafer_manufacturing",
        description: "8英寸特色工艺、功率器件、模拟芯片",
        capacity: 60000,
        unit: "片/月",
      },
    ],
    totalOrdersReceived: 18,
    totalOrdersCompleted: 16,
  },
  {
    name: "经开区恒信电子材料有限公司",
    shortName: "恒信电子",
    industry: "新材料",
    description: "生产半导体封装用高端材料，包括键合丝、塑封料、基板材料等",
    contactPerson: "吴敏",
    contactPhone: "13800138008",
    email: "wumin@hengxin.com",
    address: "经开区新材料产业园C区",
    capabilities: [
      {
        type: "special_materials",
        description: "键合丝、塑封料、基板材料、导热材料",
        capacity: 3000,
        unit: "吨/年",
      },
    ],
    totalOrdersReceived: 25,
    totalOrdersCompleted: 22,
  },
  {
    name: "经开区信达封测技术有限公司",
    shortName: "信达封测",
    industry: "半导体封测",
    description:
      "专注于存储芯片和逻辑芯片的封装测试服务，具备COB、COG等先进工艺",
    contactPerson: "孙磊",
    contactPhone: "13800138009",
    email: "sunlei@xinda.com",
    address: "经开区封测产业园2号楼",
    capabilities: [
      {
        type: "packaging_testing",
        description: "存储芯片封测、逻辑芯片封测、COB/COG工艺",
        capacity: 15000000,
        unit: "颗/月",
      },
    ],
    totalOrdersReceived: 22,
    totalOrdersCompleted: 19,
  },
  {
    name: "经开区精工智能装备有限公司",
    shortName: "精工智能",
    industry: "高端装备",
    description:
      "专注于半导体封装设备和测试设备的研发制造，提供智能制造解决方案",
    contactPerson: "黄华",
    contactPhone: "13800138010",
    email: "huanghua@jinggong.com",
    address: "经开区装备制造产业园二期",
    capabilities: [
      {
        type: "equipment_manufacturing",
        description: "封装设备、测试设备、AGV、智能制造系统",
        capacity: 200,
        unit: "台/年",
      },
    ],
    totalOrdersReceived: 12,
    totalOrdersCompleted: 10,
  },
];

const createRequirements = async (companyMap) => {
  const requirements = [
    {
      companyId: companyMap["芯创微"]._id,
      title: "AI推理芯片晶圆代工需求",
      description:
        "我司新一代AI推理芯片已完成设计，需要12英寸晶圆代工服务，采用14nm工艺",
      capabilityNeeded: "wafer_manufacturing",
      quantity: 50000,
      unit: "片",
      specifications: ["12英寸晶圆", "14nm工艺", "良率>95%"],
      deliveryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      budget: 50000000,
      priority: "urgent",
      tags: ["AI芯片", "14nm", "12英寸"],
    },
    {
      companyId: companyMap["联芯科技"]._id,
      title: "IoT MCU芯片封测需求",
      description: "面向智能家居的低功耗MCU芯片，需要封装和测试服务",
      capabilityNeeded: "packaging_testing",
      quantity: 5000000,
      unit: "颗",
      specifications: ["QFN48封装", "低功耗测试", "工业级温度"],
      deliveryDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      budget: 8000000,
      priority: "high",
      tags: ["MCU", "低功耗", "QFN"],
    },
    {
      companyId: companyMap["晶芯硅"]._id,
      title: "12英寸晶圆生产线光刻胶采购",
      description: "新增12英寸生产线需要大量ArF光刻胶，要求纯度达到半导体级",
      capabilityNeeded: "special_materials",
      quantity: 200,
      unit: "吨",
      specifications: ["ArF光刻胶", "半导体级", "金属杂质<1ppb"],
      deliveryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      budget: 12000000,
      priority: "urgent",
      tags: ["光刻胶", "ArF", "高纯度"],
    },
    {
      companyId: companyMap["封测科技"]._id,
      title: "先进封装设备采购需求",
      description: "扩产先进封装生产线，需要采购键合机、贴片机等设备",
      capabilityNeeded: "equipment_manufacturing",
      quantity: 15,
      unit: "台",
      specifications: ["高精度键合机", "高速贴片机", "AOI检测设备"],
      deliveryDate: new Date(Date.now() + 120 * 24 * 60 * 60 * 1000),
      budget: 25000000,
      priority: "high",
      tags: ["封装设备", "键合机", "贴片机"],
    },
    {
      companyId: companyMap["智科装备"]._id,
      title: "刻蚀设备控制系统芯片设计",
      description: "新一代刻蚀设备需要定制化的运动控制芯片设计服务",
      capabilityNeeded: "chip_design",
      quantity: 3,
      unit: "款",
      specifications: ["运动控制芯片", "实时性", "高可靠性"],
      deliveryDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      budget: 3000000,
      priority: "medium",
      tags: ["运动控制", "工业级", "高可靠"],
    },
    {
      companyId: companyMap["润晶半导"]._id,
      title: "8英寸晶圆生产线特种气体需求",
      description: "特色工艺生产线需要持续供应电子特气，包括SiH4、PH3等",
      capabilityNeeded: "special_materials",
      quantity: 500,
      unit: "吨",
      specifications: ["电子特气", "6N纯度", "稳定供应"],
      deliveryDate: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
      budget: 8000000,
      priority: "high",
      tags: ["电子特气", "高纯度", "稳定供应"],
    },
    {
      companyId: companyMap["信达封测"]._id,
      title: "存储芯片晶圆代工需求",
      description: "NAND Flash存储芯片需要8英寸晶圆代工服务",
      capabilityNeeded: "wafer_manufacturing",
      quantity: 30000,
      unit: "片",
      specifications: ["8英寸晶圆", "存储工艺", "良率>90%"],
      deliveryDate: new Date(Date.now() + 75 * 24 * 60 * 60 * 1000),
      budget: 20000000,
      priority: "high",
      tags: ["存储芯片", "8英寸", "NAND"],
    },
    {
      companyId: companyMap["华创材料"]._id,
      title: "新材料研发测试芯片设计",
      description: "为验证新材料性能，需要设计多款测试芯片",
      capabilityNeeded: "chip_design",
      quantity: 5,
      unit: "款",
      specifications: ["测试芯片", "材料验证", "多参数测试"],
      deliveryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      budget: 1500000,
      priority: "medium",
      tags: ["测试芯片", "材料验证", "研发"],
    },
    {
      companyId: companyMap["精工智能"]._id,
      title: "AGV控制系统芯片封测",
      description: "AGV小车控制芯片需要QFP封装和功能测试",
      capabilityNeeded: "packaging_testing",
      quantity: 1000000,
      unit: "颗",
      specifications: ["QFP144封装", "工业级测试", "宽温工作"],
      deliveryDate: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000),
      budget: 3000000,
      priority: "medium",
      tags: ["AGV", "QFP", "工业级"],
    },
    {
      companyId: companyMap["恒信电子"]._id,
      title: "封装材料生产线检测设备",
      description: "新建封装材料生产线需要在线检测设备和质量控制系统",
      capabilityNeeded: "equipment_manufacturing",
      quantity: 8,
      unit: "台",
      specifications: ["在线检测设备", "X-Ray检测", "厚度测量"],
      deliveryDate: new Date(Date.now() + 100 * 24 * 60 * 60 * 1000),
      budget: 6000000,
      priority: "medium",
      tags: ["检测设备", "X-Ray", "在线测量"],
    },
  ];

  return Requirement.insertMany(requirements);
};

const createOrders = async (companyMap, requirementMap) => {
  const now = new Date();

  const orders = [
    {
      orderNumber: generateOrderNumber(),
      requirementId: requirementMap["AI推理芯片晶圆代工需求"]._id,
      buyerCompanyId: companyMap["芯创微"]._id,
      supplierCompanyId: companyMap["晶芯硅"]._id,
      title: "AI推理芯片晶圆代工",
      description: "新一代AI推理芯片14nm工艺代工",
      capabilityType: "wafer_manufacturing",
      totalQuantity: 50000,
      unit: "片",
      totalPrice: 45000000,
      deliveryCycle: 90,
      currentStage: "mass_production",
      prototypeRequired: true,
      prototypeRetries: 1,
      prototypeRecords: [
        {
          batchNumber: "PROT-001",
          submittedAt: new Date(now.getTime() - 40 * 24 * 60 * 60 * 1000),
          quantity: 25,
          specifications: ["12英寸晶圆", "14nm工艺"],
          testReport: "第一轮良率85%，需优化工艺参数",
          result: "retry",
          reviewMessage: "良率偏低，调整离子注入参数后重打",
          reviewedAt: new Date(now.getTime() - 35 * 24 * 60 * 60 * 1000),
          reviewedBy: "张伟",
        },
        {
          batchNumber: "PROT-002",
          submittedAt: new Date(now.getTime() - 25 * 24 * 60 * 60 * 1000),
          quantity: 25,
          specifications: ["12英寸晶圆", "14nm工艺", "优化注入参数"],
          testReport: "良率96.5%，性能达标",
          result: "pass",
          reviewMessage: "打样通过，可进入量产",
          reviewedAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
          reviewedBy: "张伟",
        },
      ],
      deliveryBatches: [
        {
          batchNumber: "BATCH-001",
          plannedQuantity: 10000,
          actualQuantity: 10000,
          plannedDeliveryDate: new Date(
            now.getTime() - 5 * 24 * 60 * 60 * 1000,
          ),
          actualDeliveryDate: new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000),
          status: "accepted",
          inspectionReport: "抽检合格，良率97.2%",
          acceptanceResult: "accepted",
          acceptedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          remarks: "提前交付，质量优良",
        },
        {
          batchNumber: "BATCH-002",
          plannedQuantity: 10000,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 2 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
        {
          batchNumber: "BATCH-003",
          plannedQuantity: 10000,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 9 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
        {
          batchNumber: "BATCH-004",
          plannedQuantity: 10000,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 16 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
        {
          batchNumber: "BATCH-005",
          plannedQuantity: 10000,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 23 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
      ],
      totalDelivered: 10000,
      totalAccepted: 10000,
      status: "active",
      signedByBuyer: true,
      signedBySupplier: true,
      signedAt: new Date(now.getTime() - 45 * 24 * 60 * 60 * 1000),
      specifications: ["12英寸晶圆", "14nm工艺", "良率>95%"],
      stageHistory: [
        {
          stage: "negotiation",
          enteredAt: new Date(now.getTime() - 50 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 46 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "prototyping",
          enteredAt: new Date(now.getTime() - 46 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
          remarks: "两次打样后通过",
          operator: "system",
        },
        {
          stage: "mass_production",
          enteredAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
      ],
    },
    {
      orderNumber: generateOrderNumber(),
      requirementId: requirementMap["IoT MCU芯片封测需求"]._id,
      buyerCompanyId: companyMap["联芯科技"]._id,
      supplierCompanyId: companyMap["封测科技"]._id,
      title: "IoT MCU芯片封装测试",
      description: "智能家居用低功耗MCU芯片封装和测试",
      capabilityType: "packaging_testing",
      totalQuantity: 5000000,
      unit: "颗",
      totalPrice: 7500000,
      deliveryCycle: 60,
      currentStage: "prototyping",
      prototypeRequired: true,
      prototypeRetries: 0,
      prototypeRecords: [
        {
          batchNumber: "PROT-001",
          submittedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          quantity: 100,
          specifications: ["QFN48封装", "低功耗设计"],
          testReport: "样品已提交，等待测试",
          result: "pending",
        },
      ],
      deliveryBatches: generateBatches(5000000, 60),
      totalDelivered: 0,
      totalAccepted: 0,
      status: "active",
      signedByBuyer: true,
      signedBySupplier: true,
      signedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
      specifications: ["QFN48封装", "低功耗测试", "工业级温度"],
      stageHistory: [
        {
          stage: "negotiation",
          enteredAt: new Date(now.getTime() - 18 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "prototyping",
          enteredAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
      ],
    },
    {
      orderNumber: generateOrderNumber(),
      requirementId: requirementMap["12英寸晶圆生产线光刻胶采购"]._id,
      buyerCompanyId: companyMap["晶芯硅"]._id,
      supplierCompanyId: companyMap["华创材料"]._id,
      title: "ArF光刻胶长期供应",
      description: "12英寸生产线ArF光刻胶批量采购",
      capabilityType: "special_materials",
      totalQuantity: 200,
      unit: "吨",
      totalPrice: 11500000,
      deliveryCycle: 30,
      currentStage: "delivery",
      prototypeRequired: false,
      deliveryBatches: [
        {
          batchNumber: "BATCH-001",
          plannedQuantity: 50,
          actualQuantity: 50,
          plannedDeliveryDate: new Date(
            now.getTime() - 10 * 24 * 60 * 60 * 1000,
          ),
          actualDeliveryDate: new Date(
            now.getTime() - 11 * 24 * 60 * 60 * 1000,
          ),
          status: "accepted",
          inspectionReport: "纯度检测合格，金属杂质<0.5ppb",
          acceptanceResult: "accepted",
          acceptedAt: new Date(now.getTime() - 8 * 24 * 60 * 60 * 1000),
        },
        {
          batchNumber: "BATCH-002",
          plannedQuantity: 50,
          actualQuantity: 50,
          plannedDeliveryDate: new Date(
            now.getTime() - 3 * 24 * 60 * 60 * 1000,
          ),
          actualDeliveryDate: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          status: "delivered",
          inspectionReport: "待检",
        },
        {
          batchNumber: "BATCH-003",
          plannedQuantity: 50,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 4 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
        {
          batchNumber: "BATCH-004",
          plannedQuantity: 50,
          actualQuantity: 0,
          plannedDeliveryDate: new Date(
            now.getTime() + 11 * 24 * 60 * 60 * 1000,
          ),
          status: "pending",
        },
      ],
      totalDelivered: 100,
      totalAccepted: 50,
      status: "active",
      signedByBuyer: true,
      signedBySupplier: true,
      signedAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
      specifications: ["ArF光刻胶", "半导体级", "金属杂质<1ppb"],
      stageHistory: [
        {
          stage: "negotiation",
          enteredAt: new Date(now.getTime() - 25 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "mass_production",
          enteredAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 11 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "delivery",
          enteredAt: new Date(now.getTime() - 11 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
      ],
    },
    {
      orderNumber: generateOrderNumber(),
      requirementId: requirementMap["存储芯片晶圆代工需求"]._id,
      buyerCompanyId: companyMap["信达封测"]._id,
      supplierCompanyId: companyMap["润晶半导"]._id,
      title: "NAND Flash晶圆代工",
      description: "8英寸NAND Flash存储芯片代工",
      capabilityType: "wafer_manufacturing",
      totalQuantity: 30000,
      unit: "片",
      totalPrice: 18000000,
      deliveryCycle: 75,
      currentStage: "negotiation",
      prototypeRequired: true,
      deliveryBatches: generateBatches(30000, 75),
      totalDelivered: 0,
      totalAccepted: 0,
      status: "active",
      signedByBuyer: true,
      signedBySupplier: false,
      specifications: ["8英寸晶圆", "存储工艺", "良率>90%"],
      stageHistory: [
        {
          stage: "negotiation",
          enteredAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
      ],
    },
    {
      orderNumber: generateOrderNumber(),
      buyerCompanyId: companyMap["封测科技"]._id,
      supplierCompanyId: companyMap["恒信电子"]._id,
      title: "高端塑封料批量供应",
      description: "先进封装用高导热塑封料年度采购",
      capabilityType: "special_materials",
      totalQuantity: 800,
      unit: "吨",
      totalPrice: 24000000,
      deliveryCycle: 365,
      currentStage: "completed",
      prototypeRequired: false,
      deliveryBatches: generateCompletedBatches(800, 365),
      totalDelivered: 800,
      totalAccepted: 800,
      status: "active",
      signedByBuyer: true,
      signedBySupplier: true,
      signedAt: new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000),
      specifications: ["高导热塑封料", "环氧模塑料", "无卤环保"],
      stageHistory: [
        {
          stage: "negotiation",
          enteredAt: new Date(now.getTime() - 410 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "mass_production",
          enteredAt: new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 380 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "delivery",
          enteredAt: new Date(now.getTime() - 380 * 24 * 60 * 60 * 1000),
          exitedAt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
          operator: "system",
        },
        {
          stage: "completed",
          enteredAt: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
          remarks: "全年订单圆满完成",
          operator: "system",
        },
      ],
    },
  ];

  return CollaborationOrder.insertMany(orders);
};

function generateBatches(totalQuantity, deliveryCycle) {
  const batches = [];
  const batchCount = Math.max(1, Math.ceil(deliveryCycle / 7));
  const batchQuantity = Math.ceil(totalQuantity / batchCount);
  let remaining = totalQuantity;
  const now = new Date();

  for (let i = 0; i < batchCount; i++) {
    const qty = Math.min(batchQuantity, remaining);
    batches.push({
      batchNumber: `BATCH-${String(i + 1).padStart(3, "0")}`,
      plannedQuantity: qty,
      actualQuantity: 0,
      plannedDeliveryDate: new Date(
        now.getTime() + (i + 1) * 7 * 24 * 60 * 60 * 1000,
      ),
      status: "pending",
    });
    remaining -= qty;
  }
  return batches;
}

function generateCompletedBatches(totalQuantity, deliveryCycle) {
  const batches = [];
  const batchCount = Math.max(1, Math.ceil(deliveryCycle / 30));
  const batchQuantity = Math.ceil(totalQuantity / batchCount);
  let remaining = totalQuantity;
  const now = new Date();

  for (let i = 0; i < batchCount; i++) {
    const qty = Math.min(batchQuantity, remaining);
    batches.push({
      batchNumber: `BATCH-${String(i + 1).padStart(3, "0")}`,
      plannedQuantity: qty,
      actualQuantity: qty,
      plannedDeliveryDate: new Date(
        now.getTime() - (batchCount - i) * 30 * 24 * 60 * 60 * 1000,
      ),
      actualDeliveryDate: new Date(
        now.getTime() - (batchCount - i) * 30 * 24 * 60 * 60 * 1000,
      ),
      status: "accepted",
      inspectionReport: "质量合格",
      acceptanceResult: "accepted",
      acceptedAt: new Date(
        now.getTime() - (batchCount - i - 1) * 30 * 24 * 60 * 60 * 1000,
      ),
    });
    remaining -= qty;
  }
  return batches;
}

const seedDatabase = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("Connected to database");

    console.log("Clearing existing data...");
    await Promise.all([
      Company.deleteMany({}),
      Requirement.deleteMany({}),
      CollaborationOrder.deleteMany({}),
      CollaborationIntent.deleteMany({}),
    ]);

    console.log("Creating companies...");
    const createdCompanies = await Company.insertMany(companies);
    const companyMap = {};
    createdCompanies.forEach((c) => {
      companyMap[c.shortName] = c;
    });
    console.log(`Created ${createdCompanies.length} companies`);

    console.log("Creating requirements...");
    const createdRequirements = await createRequirements(companyMap);
    const requirementMap = {};
    createdRequirements.forEach((r) => {
      requirementMap[r.title] = r;
    });
    console.log(`Created ${createdRequirements.length} requirements`);

    console.log("Creating orders...");
    const createdOrders = await createOrders(companyMap, requirementMap);
    console.log(`Created ${createdOrders.length} collaboration orders`);

    console.log("Creating collaboration intents...");
    const intents = [
      {
        requirementId: requirementMap["先进封装设备采购需求"]._id,
        fromCompanyId: companyMap["封测科技"]._id,
        toCompanyId: companyMap["智科装备"]._id,
        message: "我们需要采购先进封装生产线设备，希望能洽谈合作",
        proposedQuantity: 15,
        proposedUnit: "台",
        proposedDeliveryCycle: 120,
        proposedPrice: 24000000,
        capabilityType: "equipment_manufacturing",
        status: "pending",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        matchedScore: 92,
      },
      {
        requirementId: requirementMap["AGV控制系统芯片封测"]._id,
        fromCompanyId: companyMap["精工智能"]._id,
        toCompanyId: companyMap["信达封测"]._id,
        message: "AGV控制芯片封测项目，期待合作",
        proposedQuantity: 1000000,
        proposedUnit: "颗",
        proposedDeliveryCycle: 50,
        proposedPrice: 2800000,
        capabilityType: "packaging_testing",
        status: "accepted",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        matchedScore: 88,
        responseMessage: "同意合作，将按进度交付",
      },
    ];
    const createdIntents = await CollaborationIntent.insertMany(intents);
    console.log(`Created ${createdIntents.length} collaboration intents`);

    console.log("\n" + "═".repeat(60));
    console.log("  数据库种子数据创建成功！");
    console.log("═".repeat(60));
    console.log(`  企业数量: ${createdCompanies.length}`);
    console.log(`  需求数量: ${createdRequirements.length}`);
    console.log(`  协作订单: ${createdOrders.length}`);
    console.log(`  协作意向: ${createdIntents.length}`);
    console.log("═".repeat(60));
    console.log("\n  企业列表:");
    createdCompanies.forEach((c) => {
      const caps = c.capabilities
        .map((cap) => `${cap.type}: ${cap.capacity} ${cap.unit}`)
        .join(", ");
      console.log(`  - ${c.name} (${c.shortName}): ${caps}`);
    });
    console.log("═".repeat(60));

    process.exit(0);
  } catch (error) {
    console.error("Error seeding database:", error);
    process.exit(1);
  }
};

seedDatabase();
