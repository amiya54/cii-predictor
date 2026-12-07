/**
 * CII 碳强度估算内核
 * 口径来源：
 * - CIIref = a * Capacity^(-c)            MEPC.353(78) / 中国船级社 GD 35-2022 表 2.1.1
 * - Required = (1 - Z) * CIIref          MEPC.338(76) 及 MEPC.400(83) 修订
 * - A-E 边界 d1..d4                      MEPC.354(78) 表 1
 * - 燃油碳转换因子 CF (t CO2 / t fuel)    MEPC.364(79)
 * 说明：本模块为估算工具，不是船级社签发的正式 CII 评级。
 */

var SHIP_TYPES = [
  { key: 'bulk', label: '散货船', cap: 'DWT' },
  { key: 'gas', label: '气体运输船', cap: 'DWT' },
  { key: 'tanker', label: '液货船 / 油轮', cap: 'DWT' },
  { key: 'container', label: '集装箱船', cap: 'DWT' },
  { key: 'general', label: '杂货船', cap: 'DWT' },
  { key: 'reefer', label: '冷藏货船', cap: 'DWT' },
  { key: 'combination', label: '兼用船', cap: 'DWT' },
  { key: 'lng', label: 'LNG 运输船', cap: 'DWT' },
  { key: 'rovo', label: '滚装货船（车辆运输船）', cap: 'GT' },
  { key: 'roro', label: '滚装货船', cap: 'GT' },
  { key: 'ropax', label: '滚装客船', cap: 'GT' },
  { key: 'ropaxHsc', label: '滚装客船（SOLAS X 高速船）', cap: 'GT' },
  { key: 'cruise', label: '豪华邮轮', cap: 'GT' }
];

/**
 * 船型 -> 参考线参数段。capMax 表示该船型计算时使用的载运能力上限。
 */
var REF_PARAMS = {
  bulk: [
    { min: 0, max: 279000, a: 4745, c: 0.622, capMax: 279000 }
  ],
  gas: [
    { min: 0, max: 65000, a: 8104, c: 0.639, capMax: null },
    { min: 65000, max: Infinity, a: 14405e7, c: 2.071, capMax: null }
  ],
  tanker: [
    { min: 0, max: Infinity, a: 5247, c: 0.610, capMax: null }
  ],
  container: [
    { min: 0, max: Infinity, a: 1984, c: 0.489, capMax: null }
  ],
  general: [
    { min: 0, max: 20000, a: 588, c: 0.3885, capMax: null },
    { min: 20000, max: Infinity, a: 31948, c: 0.792, capMax: null }
  ],
  reefer: [
    { min: 0, max: Infinity, a: 4600, c: 0.557, capMax: null }
  ],
  combination: [
    { min: 0, max: Infinity, a: 5119, c: 0.622, capMax: null }
  ],
  lng: [
    { min: 0, max: 65000, a: 14779e10, c: 2.673, capMax: 65000 },
    { min: 65000, max: 100000, a: 14479e10, c: 2.673, capMax: null },
    { min: 100000, max: Infinity, a: 9.827, c: 0, capMax: null }
  ],
  rovo: [
    { min: 0, max: 30000, a: 330, c: 0.329, capMax: null },
    { min: 30000, max: Infinity, a: 3627, c: 0.590, capMax: 57700 }
  ],
  roro: [
    { min: 0, max: Infinity, a: 1967, c: 0.485, capMax: null }
  ],
  ropax: [
    { min: 0, max: Infinity, a: 2023, c: 0.460, capMax: null }
  ],
  ropaxHsc: [
    { min: 0, max: Infinity, a: 4196, c: 0.460, capMax: null }
  ],
  cruise: [
    { min: 0, max: Infinity, a: 930, c: 0.383, capMax: null }
  ]
};

var BOUNDARIES = {
  bulk: [0.86, 0.94, 1.06, 1.18],
  gas: [0.81, 0.91, 1.12, 1.44],
  gasSmall: [0.85, 0.95, 1.06, 1.25],
  tanker: [0.82, 0.93, 1.08, 1.28],
  container: [0.83, 0.94, 1.07, 1.19],
  general: [0.83, 0.94, 1.06, 1.19],
  reefer: [0.78, 0.91, 1.07, 1.20],
  combination: [0.87, 0.96, 1.06, 1.14],
  lng: [0.89, 0.98, 1.06, 1.13],
  lngSmall: [0.78, 0.92, 1.10, 1.37],
  rovo: [0.86, 0.94, 1.06, 1.16],
  roro: [0.76, 0.89, 1.08, 1.27],
  ropax: [0.76, 0.92, 1.14, 1.30],
  ropaxHsc: [0.76, 0.92, 1.14, 1.30],
  cruise: [0.87, 0.95, 1.06, 1.16]
};

var Z_FACTORS = {
  2023: 0.05,
  2024: 0.07,
  2025: 0.09,
  2026: 0.11,
  2027: 0.13625,
  2028: 0.1625,
  2029: 0.18875,
  2030: 0.215
};

/** 燃料：CF 为 IMO 碳转换因子；sfocMain/sfocAux 为功率模式默认比油耗（g/kWh），可覆盖。 */
var FUELS = [
  { key: 'hfo', label: '重油 HFO / VLSFO', cf: 3.114, sfocMain: 175, sfocAux: 200 },
  { key: 'lfo', label: '轻油 LFO', cf: 3.151, sfocMain: 185, sfocAux: 205 },
  { key: 'mgo', label: '柴油 / MGO / MDO', cf: 3.206, sfocMain: 190, sfocAux: 205 },
  { key: 'lng', label: 'LNG', cf: 2.750, sfocMain: 158, sfocAux: 190 },
  { key: 'lpgp', label: 'LPG（丙烷）', cf: 3.000, sfocMain: 180, sfocAux: 200 },
  { key: 'lpgb', label: 'LPG（丁烷）', cf: 3.030, sfocMain: 180, sfocAux: 200 },
  { key: 'ethane', label: '乙烷', cf: 2.927, sfocMain: 175, sfocAux: 200 },
  { key: 'methanol', label: '甲醇（天然气制）', cf: 1.375, sfocMain: 210, sfocAux: 225 },
  { key: 'ethanol', label: '乙醇', cf: 1.913, sfocMain: 210, sfocAux: 225 }
];

function getFuel(key) {
  for (var i = 0; i < FUELS.length; i++) {
    if (FUELS[i].key === key) return FUELS[i];
  }
  return FUELS[0];
}

function getShipType(key) {
  for (var i = 0; i < SHIP_TYPES.length; i++) {
    if (SHIP_TYPES[i].key === key) return SHIP_TYPES[i];
  }
  return SHIP_TYPES[0];
}

function getRefSegment(typeKey, capacity) {
  var segments = REF_PARAMS[typeKey] || REF_PARAMS.bulk;
  for (var i = 0; i < segments.length; i++) {
    var s = segments[i];
    if (capacity >= s.min && capacity < s.max) return s;
  }
  return segments[segments.length - 1];
}

/** 参考线 CIIref = a * Capacity^(-c)，部分船型有载运能力上限。 */
function referenceCII(typeKey, capacity) {
  var s = getRefSegment(typeKey, capacity);
  var cap = capacity;
  if (s.capMax !== null && cap > s.capMax) cap = s.capMax;
  return s.a * Math.pow(cap, -s.c);
}

function boundaryVector(typeKey, capacity) {
  if (typeKey === 'gas' && capacity < 65000) return BOUNDARIES.gasSmall;
  if (typeKey === 'lng' && capacity < 100000) return BOUNDARIES.lngSmall;
  return BOUNDARIES[typeKey] || BOUNDARIES.bulk;
}

function requiredCII(ref, year) {
  var z = Z_FACTORS[year];
  if (typeof z !== 'number') z = Z_FACTORS[2030];
  return ref * (1 - z);
}

/** 实达值 / 要求值 的比值 -> A-E；边界来自 G4，按船型区分。 */
function ratingOf(ratio, typeKey, capacity) {
  var d = boundaryVector(typeKey, capacity);
  if (ratio < d[0]) return 'A';
  if (ratio < d[1]) return 'B';
  if (ratio < d[2]) return 'C';
  if (ratio < d[3]) return 'D';
  return 'E';
}

function num(value, fallback) {
  var n = parseFloat(value);
  return isNaN(n) ? fallback : n;
}

/**
 * 主计算入口。
 * input:
 *   mode: 'fuel' | 'power'
 *   shipType, capacity, baseYear, distanceNm
 *   mainFuel, auxFuel
 *   mainFuelT, auxFuelT               （fuel 模式）
 *   meKw, mainLoadPct, auxKw, auxLoadPct, speedKn, portDays,
 *   mainSfoc, auxSfoc                 （power 模式）
 *   improvePct                        （预测期年度碳强度改善率）
 * 返回 { error, ... } 或完整结果。
 */
function calcCII(input) {
  var ship = getShipType(input.shipType);
  var capacity = num(input.capacity, 0);
  var distance = num(input.distanceNm, 0);
  var baseYear = Math.round(num(input.baseYear, 2026));
  var improvePct = num(input.improvePct, 0);

  if (capacity <= 0) return { error: ship.cap + ' 必须大于 0' };
  if (distance <= 0) return { error: '年航行海里必须大于 0' };
  if (baseYear < 2023 || baseYear > 2030) return { error: '基准年份需在 2023—2030 之间' };

  var mainFuel = getFuel(input.mainFuel);
  var auxFuel = getFuel(input.auxFuel);
  var mainFuelT = 0;
  var auxFuelT = 0;
  var sailingHours = 0;
  var portHours = 0;
  var autoLoad = false;
  var refSpeedKn = 13.5;
  var effMainLoadPct = input.mainLoadPct;

  if (input.mode === 'fuel') {
    mainFuelT = num(input.mainFuelT, 0);
    auxFuelT = num(input.auxFuelT, 0);
    if (mainFuelT < 0 || auxFuelT < 0) return { error: '燃油消耗量不能为负' };
    if (mainFuelT + auxFuelT <= 0) return { error: '请至少填写一项年度燃油消耗量' };
  } else {
    var meKw = num(input.meKw, 0);
    var mainLoadPct = num(input.mainLoadPct, 80);
    var auxKw = num(input.auxKw, 0);
    var auxLoadPct = num(input.auxLoadPct, 30);
    var speedKn = num(input.speedKn, 0);
    portHours = num(input.portDays, 0) * 24;
    if (meKw <= 0) return { error: '主机额定功率必须大于 0' };
    if (auxKw < 0) return { error: '辅机功率不能为负' };
    if (speedKn <= 0) return { error: '服务航速必须大于 0' };
    if (mainLoadPct < 0 || mainLoadPct > 100 || auxLoadPct < 0 || auxLoadPct > 100) {
      return { error: '负荷率需在 0—100% 之间' };
    }
    var mainSfoc = num(input.mainSfoc, mainFuel.sfocMain);
    var auxSfoc = num(input.auxSfoc, auxFuel.sfocAux);
    if (mainSfoc <= 0 || auxSfoc <= 0) return { error: '比油耗 SFOC 必须大于 0' };
    // 螺旋桨定律：主机功率 ∝ 航速³。默认关闭，保持原「负荷率固定」行为；
    // 勾选时，填写的主机负荷率视为参考航速下的负荷，按 (实际航速/参考航速)³ 修正。
    autoLoad = input.autoLoad === true || input.autoLoad === 'true' || input.autoLoad === 'on';
    refSpeedKn = num(input.refSpeedKn, 13.5);
    if (autoLoad && refSpeedKn <= 0) return { error: '参考航速必须大于 0' };
    effMainLoadPct = mainLoadPct;
    if (autoLoad) {
      effMainLoadPct = mainLoadPct * Math.pow(speedKn / refSpeedKn, 3);
      if (effMainLoadPct > 100) effMainLoadPct = 100;
    }
    sailingHours = distance / speedKn;
    mainFuelT = meKw * (effMainLoadPct / 100) * sailingHours * mainSfoc / 1e6;
    auxFuelT = auxKw * (auxLoadPct / 100) * (sailingHours + portHours) * auxSfoc / 1e6;
    if (mainFuelT + auxFuelT <= 0) return { error: '按功率航速估算的燃油量为 0，请检查负荷率' };
  }

  var co2T = mainFuelT * mainFuel.cf + auxFuelT * auxFuel.cf;
  var attained = co2T * 1e6 / (capacity * distance);
  var ref = referenceCII(input.shipType, capacity);
  var requiredBase = requiredCII(ref, baseYear);
  var boundary = boundaryVector(input.shipType, capacity);

  var rows = [];
  for (var year = baseYear; year <= 2030; year++) {
    var attainedY = attained * Math.pow(1 - improvePct / 100, year - baseYear);
    var requiredY = requiredCII(ref, year);
    var ratio = attainedY / requiredY;
    rows.push({
      year: year,
      attained: attainedY,
      required: requiredY,
      boundaryA: requiredY * boundary[0],
      boundaryC: requiredY * boundary[2],
      boundaryE: requiredY * boundary[3],
      ratio: ratio,
      rating: ratingOf(ratio, input.shipType, capacity)
    });
  }

  var last = rows[rows.length - 1];
  return {
    error: null,
    shipLabel: ship.label,
    capacityLabel: ship.cap,
    capacity: capacity,
    mode: input.mode === 'power' ? 'power' : 'fuel',
    baseYear: baseYear,
    distanceNm: distance,
    mainFuelLabel: mainFuel.label,
    auxFuelLabel: auxFuel.label,
    mainFuelT: mainFuelT,
    auxFuelT: auxFuelT,
    co2T: co2T,
    sailingHours: sailingHours,
    portHours: portHours,
    autoLoad: autoLoad,
    refSpeedKn: refSpeedKn,
    effMainLoadPct: effMainLoadPct,
    reference: ref,
    attained: attained,
    requiredBase: requiredBase,
    ratingBase: rows[0].rating,
    attained2030: last.attained,
    required2030: last.required,
    rating2030: last.rating,
    flatRating2030: ratingOf(attained / last.required, input.shipType, capacity),
    boundary: boundary,
    rows: rows,
    improvePct: improvePct
  };
}

module.exports = {
  SHIP_TYPES: SHIP_TYPES,
  FUELS: FUELS,
  Z_FACTORS: Z_FACTORS,
  calcCII: calcCII,
  referenceCII: referenceCII,
  requiredCII: requiredCII,
  ratingOf: ratingOf
};
