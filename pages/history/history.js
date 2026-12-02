var history = require('../../utils/history.js');
var cii = require('../../utils/cii.js');
var cloud = require('../../utils/cloud.js').cloud;

function pad(value) {
    return value < 10 ? '0' + value : String(value);
}

function timeText(ms) {
    if (!Number.isFinite(ms)) return '-';
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function ratingClass(rating) {
    return 'badge-' + String(rating).toLowerCase();
}

Page({
    data: {
        title: '云端计算记录',
        authState: 'checking',
        authError: '',
        listError: '',
        records: [],
        empty: true
    },

    rawRecords: [],

    onLoad: function () {
        this.restore();
    },

    onShow: function () {
        if (this.data.authState === 'signed-in') {
            this.reload();
        }
    },

    async restore() {
        this.setData({ authState: 'checking', authError: '' });
        var app = getApp();
        try {
            var result = await app.ensureSession();
            if (result.error || !result.data) {
                app.resetSession();
                this.setData({ authState: 'signed-out', records: [], empty: true });
                return;
            }
            this.setData({ authState: 'signed-in' });
            await this.reload();
        } catch (error) {
            app.resetSession();
            this.setData({
                authState: 'signed-out',
                records: [],
                empty: true,
                authError: '登录状态检查失败，请重试登录'
            });
        }
    },

    async onSignedIn() {
        getApp().resetSession();
        await this.restore();
    },

    async onSignOut() {
        try {
            await cloud.auth.signOut();
        } catch (error) {
            // 本地会话仍需重置。
        }
        getApp().resetSession();
        await this.restore();
    },

    async reload() {
        var result = await history.list();
        if (result.error) {
            this.setData({ records: [], empty: true, listError: result.error.message || '读取失败' });
            this.rawRecords = [];
            return;
        }
        var list = result.data || [];
        var records = [];
        for (var i = 0; i < list.length; i++) {
            var item = list[i];
            records.push({
                id: String(item.id),
                time: timeText(item.createdAt),
                ship: (item.shipLabel || '-') + ' · ' + (item.capacityLabel || '') + ' ' + Math.round(Number(item.capacity) || 0),
                mode: item.mode === 'power' ? '功率航速估算' : '燃油消耗计算',
                base: item.baseYear + ' 年 ' + Number(item.attained).toFixed(2),
                future: '2030 ' + Number(item.attained2030).toFixed(2),
                rating: item.rating2030,
                ratingClass: ratingClass(item.rating2030)
            });
        }
        this.rawRecords = list;
        this.setData({ records: records, empty: records.length === 0, listError: '' });
    },

    openRecord: function (event) {
        var id = String(event.currentTarget.dataset.id);
        var item = null;
        for (var i = 0; i < this.rawRecords.length; i++) {
            if (String(this.rawRecords[i].id) === id) {
                item = this.rawRecords[i];
                break;
            }
        }
        if (!item || !item.input) {
            wx.showToast({ title: '该记录缺少输入参数', icon: 'none' });
            return;
        }
        var app = getApp();
        app.globalData.ciiRecord = item;
        app.globalData.ciiResult = cii.calcCII(item.input);
        wx.navigateTo({ url: '/pages/result/result' });
    },

    deleteRecord: function (event) {
        var id = String(event.currentTarget.dataset.id);
        var that = this;
        wx.showModal({
            title: '删除记录',
            content: '删除后无法恢复，确认删除这条云端计算记录？',
            success: async function (res) {
                if (!res.confirm) return;
                var result = await history.remove(id);
                if (result.error) {
                    wx.showToast({ title: result.error.message || '删除失败', icon: 'none' });
                    return;
                }
                await that.reload();
            }
        });
    }
});
