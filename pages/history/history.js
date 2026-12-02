var history = require('../../utils/history.js');
var cii = require('../../utils/cii.js');

function pad(value) {
    return value < 10 ? '0' + value : String(value);
}

function timeText(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function ratingClass(rating) {
    return 'badge-' + String(rating).toLowerCase();
}

Page({
    data: {
        title: '本机计算记录',
        records: [],
        empty: true
    },

    onShow: function () {
        this.reload();
    },

    reload: function () {
        var result = history.list();
        var records = [];
        var list = result.data || [];
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            records.push({
                id: item.id,
                time: timeText(item.createdAt),
                ship: item.shipLabel + ' · ' + item.capacityLabel + ' ' + Math.round(item.capacity),
                mode: item.mode === 'power' ? '功率航速估算' : '燃油消耗计算',
                base: item.baseYear + ' 年 ' + Number(item.attained).toFixed(2),
                future: '2030 ' + Number(item.attained2030).toFixed(2),
                rating: item.rating2030,
                ratingClass: ratingClass(item.rating2030)
            });
        }
        this.setData({ records: records, empty: records.length === 0 });
    },

    openRecord: function (event) {
        var id = event.currentTarget.dataset.id;
        var result = history.list();
        for (var i = 0; i < result.data.length; i++) {
            var item = result.data[i];
            if (item.id === id) {
                if (!item.input) continue;
                var app = getApp();
                app.globalData.ciiRecord = item;
                app.globalData.ciiResult = cii.calcCII(item.input);
                wx.navigateTo({ url: '/pages/result/result' });
                return;
            }
        }
        wx.showToast({ title: '该记录缺少输入参数', icon: 'none' });
    },

    deleteRecord: function (event) {
        var id = event.currentTarget.dataset.id;
        var that = this;
        wx.showModal({
            title: '删除记录',
            content: '删除后无法恢复，确认删除这条计算记录？',
            success: function (res) {
                if (!res.confirm) return;
                history.remove(id);
                that.reload();
            }
        });
    }
});
