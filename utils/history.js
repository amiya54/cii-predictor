/**
 * CII 计算记录数据层：云端表 cii_records，按用户隔离。
 * 保留原有 add / list / remove 调用形态，读写全部改为异步。
 */
const { cloud } = require('./cloud')
const { createTableAccess } = require('./workbuddy-data-access')

const COLUMNS = [
  'id', 'created_at', 'mode', 'ship_type', 'ship_label', 'capacity_label',
  'capacity', 'base_year', 'distance_nm', 'attained', 'rating_base',
  'attained_2030', 'required_2030', 'rating_2030', 'input'
]

function toNum(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function parseInput(value) {
  if (!value) return null
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch (error) {
    return null
  }
}

const store = createTableAccess(cloud, {
  table: 'cii_records',
  columns: COLUMNS,
  orderBy: { column: 'created_at', ascending: false },
  toRow(record) {
    return {
      mode: record.mode,
      ship_type: record.shipType || null,
      ship_label: record.shipLabel || null,
      capacity_label: record.capacityLabel || null,
      capacity: toNum(record.capacity),
      base_year: toNum(record.baseYear),
      distance_nm: toNum(record.distanceNm),
      attained: toNum(record.attained),
      rating_base: record.ratingBase || null,
      attained_2030: toNum(record.attained2030),
      required_2030: toNum(record.required2030),
      rating_2030: record.rating2030 || null,
      input: record.input || null,
      owner_name: record.ownerName || null,
    }
  },
  fromRow(row) {
    return {
      id: row.id,
      createdAt: Date.parse(row.created_at),
      mode: row.mode,
      shipType: row.ship_type,
      shipLabel: row.ship_label,
      capacityLabel: row.capacity_label,
      capacity: toNum(row.capacity),
      baseYear: toNum(row.base_year),
      distanceNm: toNum(row.distance_nm),
      attained: toNum(row.attained),
      ratingBase: row.rating_base,
      attained2030: toNum(row.attained_2030),
      required2030: toNum(row.required_2030),
      rating2030: row.rating_2030,
      input: parseInput(row.input),
    }
  },
})

function friendly(error) {
  if (!error) return null
  if (error.code === 'NOT_FOUND_OR_FORBIDDEN') {
    return { code: error.code, message: '记录不存在或无权操作' }
  }
  if (error.code === 'INVALID_PAYLOAD') {
    return { code: error.code, message: '没有可保存的内容' }
  }
  if (error.code === 'CLIENT_EXCEPTION' || error.code === 'NETWORK_ERROR') {
    return { code: error.code, message: '网络异常，请稍后再试' }
  }
  return { code: error.code, message: error.message || '云端操作失败' }
}

async function currentSession() {
  const result = await cloud.auth.getSession()
  if (result.error || !result.data) return null
  return result.data
}

async function add(record) {
  const session = await currentSession()
  if (!session) return { data: null, error: { message: '请先登录' } }
  const user = session.user || {}
  const payload = Object.assign({}, record, { ownerName: user.name || null })
  const result = await store.create(payload)
  return { data: result.data, error: friendly(result.error) }
}

async function list() {
  const session = await currentSession()
  if (!session) return { data: [], error: { message: '请先登录' } }
  const result = await store.list()
  return { data: result.data || [], error: friendly(result.error) }
}

async function remove(id) {
  const session = await currentSession()
  if (!session) return { error: { message: '请先登录' } }
  const result = await store.remove(id)
  return { data: result.data, error: friendly(result.error) }
}

module.exports = { add, list, remove }
