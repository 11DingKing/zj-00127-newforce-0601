# 经开区产业协同服务平台 API 文档

## 目录
1. [系统概述](#系统概述)
2. [快速开始](#快速开始)
3. [核心能力类型](#核心能力类型)
4. [订单阶段说明](#订单阶段说明)
5. [API 接口列表](#api-接口列表)

---

## 系统概述

经开区产业协同服务平台用于撮合园区内企业间的协作，实现从需求发布、智能匹配、协作意向、订单管理到交付验收的全流程管理。

### 主要功能模块
- **企业管理**：企业注册、能力登记、产能管理
- **需求发布**：配套需求发布、规格说明
- **智能匹配**：按能力和需求自动匹配推荐
- **协作意向**：在线发起协作、约定供货量和周期
- **订单管理**：对接→打样→量产→交付全流程推进
- **产能管控**：接单量不超过富余产能，超限自动拦截
- **统计分析**：订单统计、供需热度、协作网络分析

---

## 快速开始

### 环境要求
- Node.js >= 16.0.0
- MongoDB >= 6.0.0

### 安装依赖
```bash
cd /path/to/project
npm install
```

### 配置环境变量
`.env` 文件已创建，默认配置：
```
PORT=3000
MONGODB_URI=mongodb://localhost:27017/industry-collaboration
NODE_ENV=development
```

### 初始化种子数据
```bash
npm run seed
```
将创建：10家企业、10条需求、5条订单、2条协作意向

### 启动服务
```bash
# 开发模式
npm run dev

# 生产模式
npm start
```

### 健康检查
访问 `http://localhost:3000/api/health`

---

## 核心能力类型

| 代码 | 名称 | 说明 |
|------|------|------|
| chip_design | 芯片设计 | AI芯片、嵌入式处理器、SoC设计等 |
| wafer_manufacturing | 硅片制造 | 12英寸/8英寸晶圆代工、特色工艺 |
| special_materials | 特种材料 | 光刻胶、电子特气、高纯化学品、封装材料 |
| packaging_testing | 封装测试 | 先进封装、SiP、3D堆叠、芯片测试 |
| equipment_manufacturing | 装备制造 | 半导体设备、光刻机、刻蚀机、检测设备 |

---

## 订单阶段说明

| 阶段 | 代码 | 说明 |
|------|------|------|
| 对接 | negotiation | 双方洽谈合作条款 |
| 打样 | prototyping | 样品制作与验证，不达标可退回重打或终止 |
| 量产 | mass_production | 批量生产阶段 |
| 交付 | delivery | 按批次交付、验收 |
| 完成 | completed | 订单圆满完成 |
| 终止 | terminated | 合作终止 |

---

## API 接口列表

### 1. 企业管理

#### 1.1 注册企业
```
POST /api/companies
Content-Type: application/json

{
  "name": "企业全称",
  "shortName": "简称",
  "industry": "所属行业",
  "description": "企业简介",
  "contactPerson": "联系人",
  "contactPhone": "联系电话",
  "email": "邮箱",
  "address": "地址",
  "capabilities": [
    {
      "type": "chip_design",
      "description": "能力描述",
      "capacity": 50,
      "unit": "款/年"
    }
  ]
}
```

#### 1.2 查询企业列表
```
GET /api/companies?capabilityType=chip_design&status=active&page=1&limit=20
```

#### 1.3 查询企业详情
```
GET /api/companies/:id
```
返回企业信息、各能力的产能使用情况、企业绩效数据

#### 1.4 更新企业信息
```
PUT /api/companies/:id
Content-Type: application/json
```

#### 1.5 更新企业能力
```
PUT /api/companies/:id/capabilities
Content-Type: application/json
{
  "capabilities": [
    { "type": "chip_design", "description": "...", "capacity": 60, "unit": "款/年" }
  ]
}
```

#### 1.6 查询企业某能力产能
```
GET /api/companies/:id/capacity/:capabilityType
```

#### 1.7 获取产能预警
```
GET /api/companies/capacity-warnings
```
返回所有产能利用率超过90%的企业预警

#### 1.8 停用企业
```
DELETE /api/companies/:id
```

---

### 2. 企业相关查询

#### 2.1 查询企业可匹配的需求
```
GET /api/company/:companyId/matching-requirements?limit=10
```
根据企业能力自动匹配可承接的需求

#### 2.2 查询企业协作意向
```
GET /api/company/:companyId/intents?type=sent|received|all&status=pending
```

#### 2.3 查询企业订单
```
GET /api/company/:companyId/orders?role=buyer|supplier|all&currentStage=prototyping
```

---

### 3. 需求管理

#### 3.1 发布需求
```
POST /api/requirements
Content-Type: application/json

{
  "companyId": "企业ID",
  "title": "需求标题",
  "description": "详细描述",
  "capabilityNeeded": "wafer_manufacturing",
  "quantity": 50000,
  "unit": "片",
  "specifications": ["12英寸晶圆", "14nm工艺", "良率>95%"],
  "deliveryDate": "2026-09-05T00:00:00.000Z",
  "budget": 50000000,
  "priority": "urgent",
  "tags": ["AI芯片", "14nm"]
}
```
创建成功后自动返回匹配的供应商推荐

#### 3.2 查询需求列表
```
GET /api/requirements?capabilityNeeded=wafer_manufacturing&status=open&priority=high
```

#### 3.3 查询需求详情
```
GET /api/requirements/:id
```
返回需求详情和推荐供应商

#### 3.4 更新需求
```
PUT /api/requirements/:id
```

#### 3.5 获取需求匹配推荐
```
GET /api/requirements/:id/matches?limit=5
```
返回匹配度最高的5家供应商

#### 3.6 取消需求
```
POST /api/requirements/:id/cancel
{
  "reason": "取消原因"
}
```

---

### 4. 协作意向

#### 4.1 发起协作意向
```
POST /api/intents
Content-Type: application/json

{
  "requirementId": "需求ID",
  "fromCompanyId": "发起方企业ID",
  "toCompanyId": "接收方企业ID",
  "message": "合作意向说明",
  "proposedQuantity": 50000,
  "proposedUnit": "片",
  "proposedDeliveryCycle": 90,
  "proposedPrice": 45000000,
  "capabilityType": "wafer_manufacturing",
  "matchedScore": 95
}
```
创建时自动检查产能，产能不足会拒绝

#### 4.2 查询意向列表
```
GET /api/intents?requirementId=xxx&status=pending
```

#### 4.3 查询意向详情
```
GET /api/intents/:id
```

#### 4.4 响应协作意向
```
POST /api/intents/:id/respond
Content-Type: application/json

{
  "status": "accepted|rejected|countered",
  "responseMessage": "回复说明",
  "operator": "操作人"
}
```
- `accepted`：接受后自动创建协作订单
- `rejected`：拒绝
- `countered`：还盘，需要进一步协商

---

### 5. 协作订单

#### 5.1 查询订单列表
```
GET /api/orders?buyerCompanyId=xxx&supplierCompanyId=xxx&currentStage=mass_production
```

#### 5.2 查询订单详情
```
GET /api/orders/:id
```
返回订单详情和完整时间线

#### 5.3 查询订单时间线
```
GET /api/orders/:id/timeline
```

#### 5.4 推进订单阶段
```
POST /api/orders/:id/stage
Content-Type: application/json

{
  "targetStage": "prototyping",
  "remarks": "阶段变更说明",
  "operator": "操作人"
}
```

#### 5.5 提交打样
```
POST /api/orders/:id/prototype
Content-Type: application/json

{
  "quantity": 25,
  "specifications": ["规格1", "规格2"],
  "testReport": "测试报告链接或说明",
  "operator": "操作人"
}
```

#### 5.6 审核打样
```
POST /api/orders/:id/prototype/:batchNumber/review
Content-Type: application/json

{
  "result": "pass|fail|retry",
  "reviewMessage": "审核意见",
  "operator": "操作人"
}
```
- `pass`：打样通过，自动进入量产阶段
- `fail`：打样失败，累计次数超限自动终止订单
- `retry`：重新打样

#### 5.7 提交交付
```
POST /api/orders/:id/delivery/:batchNumber
Content-Type: application/json

{
  "actualQuantity": 10000,
  "inspectionReport": "检验报告",
  "operator": "操作人"
}
```
首次提交交付自动进入交付阶段

#### 5.8 验收交付
```
POST /api/orders/:id/delivery/:batchNumber/accept
Content-Type: application/json

{
  "acceptanceResult": "accepted|rejected",
  "remarks": "验收意见",
  "operator": "操作人"
}
```
所有批次验收通过且合格率>=95%时，订单自动完成

#### 5.9 终止订单
```
POST /api/orders/:id/terminate
{
  "reason": "终止原因",
  "operator": "操作人"
}
```

---

### 6. 统计分析

#### 6.1 概览统计
```
GET /api/analytics/overview
```
返回：企业总数、需求总数、订单总数、进行中订单、已完成订单、已终止订单、达成率

#### 6.2 能力供需热力图
```
GET /api/analytics/heatmap
```
按5种能力维度统计：供应商数量、总产能、需求数量、匹配订单数、匹配率

#### 6.3 协作网络图
```
GET /api/analytics/network
```
返回：
- `nodes`：企业节点及活跃度
- `links`：企业间协作关系
- `topConnections`：协作最紧密的企业对
- `mostActiveCompanies`：最活跃的企业

#### 6.4 订单阶段分布
```
GET /api/analytics/stages
```
各阶段订单数量统计

#### 6.5 月度趋势
```
GET /api/analytics/trend?months=6
```
近N个月的新增需求、新增订单、完成订单趋势

#### 6.6 企业绩效
```
GET /api/analytics/company/:companyId
```
企业作为采购方和供应商的绩效数据

#### 6.7 完整数据看板
```
GET /api/analytics/dashboard
```
一次性返回所有统计数据

---

## 产能管控规则

1. **容量阈值**：产能利用率达到 90% 时触发预警
2. **接单限制**：产能利用率 >= 90% 时，不再推送新需求，且无法创建新订单
3. **容量计算**：已承接订单（对接、打样、量产、交付阶段）总量 / 登记产能
4. **超额拦截**：需求数量超过可用产能时，自动拒绝

---

## 智能匹配算法

匹配度评分（满分100）：
- 能力匹配：40分（具备对应能力即得）
- 产能充足：20分（产能>=需求量得满分，否则按比例）
- 交付周期：15分（周期越长得分越高）
- 历史订单数：10分（订单越多越可信）
- 历史完成率：10分（完成率越高得分越高）
- 标签匹配：5分（企业描述匹配需求标签）

---

## 数据模型关系

```
Company (企业)
  ├── capabilities [核心能力]
  └── totalOrdersReceived / totalOrdersCompleted

Requirement (需求)
  ├── companyId (发布企业)
  ├── capabilityNeeded (所需能力)
  ├── status (open/matched/in_progress/completed/cancelled)
  └── matchedOrders []

CollaborationIntent (协作意向)
  ├── requirementId
  ├── fromCompanyId (采购方)
  ├── toCompanyId (供应方)
  ├── status (pending/accepted/rejected/countered/expired)
  └── matchedScore

CollaborationOrder (协作订单)
  ├── requirementId
  ├── intentId
  ├── buyerCompanyId
  ├── supplierCompanyId
  ├── capabilityType
  ├── currentStage (negotiation/prototyping/mass_production/delivery/completed/terminated)
  ├── prototypeRecords [] (打样记录)
  ├── prototypeRetries (打样重试次数)
  ├── deliveryBatches [] (交付批次)
  ├── totalDelivered / totalAccepted
  └── stageHistory [] (阶段历史)
```
