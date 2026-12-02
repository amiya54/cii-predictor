var cii = require('../../utils/cii.js');
var history = require('../../utils/history.js');
var cloud = require('../../utils/cloud.js').cloud;

var YEARS = ['2023', '2024', '2025', '2026', '2027', '2028', '2029', '2030'];

Page({
    data: {
        title: 'CII 碳强度预测',
        subtitle: '燃油消耗 / 功率航速双模式 · 预测至 2030 年',
        authState: 'checking',
        authError: '',
        user: null,
        shipTypes: cii.SHIP_TYPES,
        shipTypeIndex: 0,
        shipTypeLabel: cii.SHIP_TYPES[0].label,
        capacityLabel: cii.SHIP_TYPES[0].cap,
        fuels: cii.FUELS,
        mainFuelIndex: 0,
        auxFuelIndex: 2,
        mainFuelLabel: cii.FUELS[0].label,
        auxFuelLabel: cii.FUELS[2].label,
        years: YEARS,
        yearIndex: 3,
        mode: 'fuel',
        form: {
            capacity: '63500',
            baseYear: '2026',
            distanceNm: '55000',
            mainFuelT: '5200',
            auxFuelT: '400',
            meKw: '24000',
            auxKw: '1500',
            mainLoadPct: '80',
            auxLoadPct: '30',
            speedKn: '13.5',
            portDays: '4',
            mainSfoc: '175',
            auxSfoc: '205',
            improvePct: '0'
        },
        errors: {},
        formError: '',
        submitting: false,
        historyCount: 0
    },

    onLoad: function () {
        this.restore();
    },

    onShow: function () {
        if (this.data.authState === 'signed-in') {
            this.refreshHistoryCount();
        }
    },

    async restore() {
        this.setData({ authState: 'checking', authError: '' });
        var app = getApp();
        try {
            var result = await app.ensureSession();
            if (result.error || !result.data) {
                app.resetSession();
                this.setData({ authState: 'signed-out', user: null, historyCount: 0 });
                return;
            }
            var user = result.data.user || {};
            this.setData({
                authState: 'signed-in',
                user: { name: user.name || '已登录用户' },
            });
            await this.refreshHistoryCount();
        } catch (error) {
            app.resetSession();
            this.setData({
                authState: 'signed-out',
                user: null,
                historyCount: 0,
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
            // 本地会话状态仍需重置，避免界面停留在已登录。
        }
        getApp().resetSession();
        await this.restore();
    },

    async refreshHistoryCount() {
        var result = await history.list();
        if (result.error) {
            this.setData({ historyCount: 0 });
            return;
        }
        this.setData({ historyCount: (result.data || []).length });
    },

    handleInput: function (event) {
        var field = event.currentTarget.dataset.field;
        if (!field) return;
        var update = {};
        update['form.' + field] = event.detail.value;
        update['errors.' + field] = '';
        update.formError = '';
        this.setData(update);
    },

    onShipTypeChange: function (event) {
        var index = Number(event.detail.value);
        var ship = cii.SHIP_TYPES[index];
        this.setData({
            shipTypeIndex: index,
            shipTypeLabel: ship.label,
            capacityLabel: ship.cap,
            errors: {}
        });
    },

    onYearChange: function (event) {
        var index = Number(event.detail.value);
        this.setData({
            yearIndex: index,
            'form.baseYear': YEARS[index]
        });
    },

    onMainFuelChange: function (event) {
        var index = Number(event.detail.value);
        var fuel = cii.FUELS[index];
        this.setData({
            mainFuelIndex: index,
            mainFuelLabel: fuel.label,
            'form.mainSfoc': String(fuel.sfocMain)
        });
    },

    onAuxFuelChange: function (event) {
        var index = Number(event.detail.value);
        var fuel = cii.FUELS[index];
        this.setData({
            auxFuelIndex: index,
            auxFuelLabel: fuel.label,
            'form.auxSfoc': String(fuel.sfocAux)
        });
    },

    onModeChange: function (event) {
        var mode = event.currentTarget.dataset.mode;
        this.setData({ mode: mode, formError: '' });
    },

    validate: function () {
        var form = this.data.form;
        var errors = {};
        var ship = cii.SHIP_TYPES[this.data.shipTypeIndex];

        if (!(parseFloat(form.capacity) > 0)) {
            errors.capacity = '请输入有效的' + ship.cap;
        }
        if (!(parseFloat(form.distanceNm) > 0)) {
            errors.distanceNm = '请输入有效的年航行海里';
        }
        if (this.data.mode === 'fuel') {
            if (parseFloat(form.mainFuelT) < 0 || parseFloat(form.auxFuelT) < 0 ||
                (!(parseFloat(form.mainFuelT) > 0) && !(parseFloat(form.auxFuelT) > 0))) {
                errors.mainFuelT = '至少填写一项大于 0 的燃油消耗量';
                errors.auxFuelT = '至少填写一项大于 0 的燃油消耗量';
            }
        } else {
            if (!(parseFloat(form.meKw) > 0)) errors.meKw = '请输入有效的主机额定功率';
            if (parseFloat(form.auxKw) < 0) errors.auxKw = '辅机功率不能为负';
            if (!(parseFloat(form.speedKn) > 0)) errors.speedKn = '请输入有效的服务航速';
            if (parseFloat(form.mainLoadPct) < 0 || parseFloat(form.mainLoadPct) > 100) {
                errors.mainLoadPct = '0—100%';
            }
            if (parseFloat(form.auxLoadPct) < 0 || parseFloat(form.auxLoadPct) > 100) {
                errors.auxLoadPct = '0—100%';
            }
        }

        var key = Object.keys(errors)[0];
        return {
            valid: !key,
            errors: errors,
            summary: key ? errors[key] : ''
        };
    },

    async handleSubmit() {
        if (this.data.submitting) return;
        var validation = this.validate();
        if (!validation.valid) {
            this.setData({ formError: validation.summary, errors: validation.errors });
            return;
        }

        var form = this.data.form;
        var input = {
            mode: this.data.mode,
            shipType: cii.SHIP_TYPES[this.data.shipTypeIndex].key,
            capacity: form.capacity,
            baseYear: form.baseYear,
            distanceNm: form.distanceNm,
            mainFuel: cii.FUELS[this.data.mainFuelIndex].key,
            auxFuel: cii.FUELS[this.data.auxFuelIndex].key,
            mainFuelT: form.mainFuelT,
            auxFuelT: form.auxFuelT,
            meKw: form.meKw,
            auxKw: form.auxKw,
            mainLoadPct: form.mainLoadPct,
            auxLoadPct: form.auxLoadPct,
            speedKn: form.speedKn,
            portDays: form.portDays,
            mainSfoc: form.mainSfoc,
            auxSfoc: form.auxSfoc,
            improvePct: form.improvePct
        };

        var result = cii.calcCII(input);
        if (result.error) {
            this.setData({ formError: result.error });
            return;
        }

        this.setData({ formError: '', submitting: true });
        var record = {
            mode: result.mode,
            shipType: input.shipType,
            shipLabel: result.shipLabel,
            capacityLabel: result.capacityLabel,
            capacity: result.capacity,
            baseYear: result.baseYear,
            distanceNm: result.distanceNm,
            attained: result.attained,
            ratingBase: result.ratingBase,
            attained2030: result.attained2030,
            required2030: result.required2030,
            rating2030: result.rating2030,
            input: input
        };

        var saved = { error: null };
        try {
            saved = await history.add(record);
        } catch (error) {
            saved = { error: { message: '网络异常' } };
        }

        var app = getApp();
        app.globalData.ciiResult = result;
        app.globalData.ciiRecord = record;
        this.setData({ submitting: false });
        if (saved.error) {
            wx.showToast({ title: '云端保存失败，结果仍可查看', icon: 'none' });
        }
        wx.navigateTo({ url: '/pages/result/result' });
    },

    goHistory: function () {
        wx.navigateTo({ url: '/pages/history/history' });
    }
});
