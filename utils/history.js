/**
 * 本机计算记录：只使用小程序本地存储，不上传，不需要令牌。
 */
var KEY = 'cii_predictor_history_v1';
var MAX = 50;

function readAll() {
  try {
    var value = wx.getStorageSync(KEY);
    if (!Array.isArray(value)) return [];
    return value;
  } catch (error) {
    return [];
  }
}

function writeAll(list) {
  try {
    wx.setStorageSync(KEY, list.slice(0, MAX));
    return { error: null };
  } catch (error) {
    return { error: '本机存储写入失败' };
  }
}

function add(record) {
  var list = readAll();
  var item = Object.assign({}, record, {
    id: String(Date.now()) + '-' + Math.floor(Math.random() * 1000),
    createdAt: Date.now()
  });
  list.unshift(item);
  var result = writeAll(list);
  return { data: item, error: result.error };
}

function list() {
  return { data: readAll(), error: null };
}

function remove(id) {
  var list = readAll().filter(function (item) {
    return item.id !== id;
  });
  return writeAll(list);
}

module.exports = {
  add: add,
  list: list,
  remove: remove
};
