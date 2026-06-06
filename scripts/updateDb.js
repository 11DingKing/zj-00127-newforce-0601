const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data', 'db.json');
const db = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));

const creditDefaults = {
  creditScore: 80,
  creditLevel: 'good',
  riskStatus: 'normal',
  totalEvaluations: 0,
  totalAnomalies: 0,
  canAcceptNewOrders: true,
};

db.Company = db.Company.map((c) => ({
  ...creditDefaults,
  ...c,
}));

if (!db.CollaborationEvaluation) db.CollaborationEvaluation = [];
if (!db.PerformanceAnomaly) db.PerformanceAnomaly = [];
if (!db.CompanyCredit) db.CompanyCredit = [];

fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), 'utf-8');
console.log('db.json 更新完成');
console.log('Company 数量:', db.Company.length);
const first = db.Company[0];
console.log('信用字段:', {
  creditScore: first.creditScore,
  creditLevel: first.creditLevel,
  riskStatus: first.riskStatus,
  totalEvaluations: first.totalEvaluations,
  totalAnomalies: first.totalAnomalies,
  canAcceptNewOrders: first.canAcceptNewOrders,
});
console.log('新集合数量:');
console.log('  CollaborationEvaluation:', db.CollaborationEvaluation.length);
console.log('  PerformanceAnomaly:', db.PerformanceAnomaly.length);
console.log('  CompanyCredit:', db.CompanyCredit.length);
