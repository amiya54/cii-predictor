var cii = require('../../utils/cii.js');

function fixed(value, digits) {
    var n = Number(value);
    if (isNaN(n)) return '-';
    return n.toFixed(digits === undefined ? 2 : digits);
}

function ratingClass(rating) {
    return 'badge-' + String(rating).toLowerCase();
}

Page({
    data: {
        title: 'CII 估算结果',
        ready: false,
        chartError: '',
        modeLabel: '',
        shipLabel: '',
        capacityLabel: '',
        capacityText: '',
        baseYear: '',
        distanceText: '',
        attainedText: '',
        requiredBaseText: '',
        referenceText: '',
        ratingBase: '',
        ratingBaseClass: '',
        ratioBaseText: '',
        mainFuelTText: '',
        auxFuelTText: '',
        mainFuelLabel: '',
        auxFuelLabel: '',
        co2Text: '',
        sailingHoursText: '',
        improveText: '',
        attained2030Text: '',
        required2030Text: '',
        rating2030: '',
        rating2030Class: '',
        gap2030Text: '',
        tableRows: [],
        note: ''
    },

    onLoad: function () {
        var app = getApp();
        var result = app.globalData.ciiResult;
        if (!result && app.globalData.ciiRecord && app.globalData.ciiRecord.input) {
            result = cii.calcCII(app.globalData.ciiRecord.input);
        }
        if (!result || result.error) {
            this.setData({
                ready: false,
                note: '没有可展示的计算结果，请返回输入页重新计算。'
            });
            return;
        }

        var rows = [];
        for (var i = 0; i < result.rows.length; i++) {
            var row = result.rows[i];
            rows.push({
                year: String(row.year),
                attained: fixed(row.attained, 2),
                required: fixed(row.required, 2),
                ratio: (row.ratio > 1 ? '+' : '') + fixed((row.ratio - 1) * 100, 1) + '%',
                rating: row.rating,
                ratingClass: ratingClass(row.rating)
            });
        }

        var gap2030 = result.required2030 > 0
            ? (result.attained2030 / result.required2030 - 1) * 100
            : 0;

        this.setData({
            ready: true,
            modeLabel: result.mode === 'power' ? '按功率 / 航速估算' : '按燃油消耗计算',
            shipLabel: result.shipLabel,
            capacityLabel: result.capacityLabel,
            capacityText: fixed(result.capacity, 0),
            baseYear: String(result.baseYear),
            distanceText: fixed(result.distanceNm, 0),
            attainedText: fixed(result.attained, 3),
            requiredBaseText: fixed(result.requiredBase, 3),
            referenceText: fixed(result.reference, 3),
            ratingBase: result.ratingBase,
            ratingBaseClass: ratingClass(result.ratingBase),
            ratioBaseText: (result.attained / result.requiredBase > 1 ? '+' : '') +
                fixed((result.attained / result.requiredBase - 1) * 100, 1) + '%',
            mainFuelTText: fixed(result.mainFuelT, 1),
            auxFuelTText: fixed(result.auxFuelT, 1),
            mainFuelLabel: result.mainFuelLabel,
            auxFuelLabel: result.auxFuelLabel,
            co2Text: fixed(result.co2T, 0),
            sailingHoursText: fixed(result.sailingHours, 0),
            improveText: fixed(result.improvePct, 1),
            attained2030Text: fixed(result.attained2030, 3),
            required2030Text: fixed(result.required2030, 3),
            rating2030: result.rating2030,
            rating2030Class: ratingClass(result.rating2030),
            gap2030Text: (gap2030 > 0 ? '+' : '') + fixed(gap2030, 1) + '%',
            tableRows: rows,
            note: '实达 CII 按「每年改善 ' + fixed(result.improvePct, 1) +
                '%」外推；要求 CII 按 IMO 折减系数逐年收紧。估算值不等同船级社签发的正式评级。'
        });
    },

    onReady: function () {
        if (this.data.ready) this.drawChart();
    },

    drawChart: function () {
        var that = this;
        if (typeof wx.createCanvasContext !== 'function') {
            this.setData({ chartError: '当前预览环境不支持画布，请使用下方逐年数据表。' });
            return;
        }
        wx.createSelectorQuery().in(this).select('#ciiChart').boundingClientRect(function (rect) {
            if (!rect || !rect.width) {
                that.setData({ chartError: '图表区域暂不可用，请使用下方逐年数据表。' });
                return;
            }
            var app = getApp();
            var result = app.globalData.ciiResult;
            if (!result && app.globalData.ciiRecord) {
                result = cii.calcCII(app.globalData.ciiRecord.input);
            }
            if (!result || !result.rows) return;

            var ctx = wx.createCanvasContext('ciiChart', that);
            var w = rect.width;
            var h = rect.height;
            var left = 46;
            var right = 14;
            var top = 18;
            var bottom = 34;
            var plotW = w - left - right;
            var plotH = h - top - bottom;

            var values = [];
            var i;
            for (i = 0; i < result.rows.length; i++) {
                var r = result.rows[i];
                values.push(r.attained);
                values.push(r.required);
                values.push(r.boundaryC);
            }
            var yMin = Math.min.apply(null, values);
            var yMax = Math.max.apply(null, values);
            var span = yMax - yMin;
            if (span < 0.5) {
                yMin = Math.max(0, yMin - 0.25);
                yMax = yMax + 0.25;
                span = yMax - yMin;
            } else {
                yMin = Math.max(0, yMin - span * 0.12);
                yMax = yMax + span * 0.12;
                span = yMax - yMin;
            }

            function xAt(index) {
                return left + plotW * index / Math.max(1, result.rows.length - 1);
            }
            function yAt(value) {
                return top + plotH * (1 - (value - yMin) / span);
            }

            ctx.clearRect(0, 0, w, h);
            ctx.setFillStyle('#ffffff');
            ctx.fillRect(0, 0, w, h);

            ctx.setStrokeStyle('#eceef1');
            ctx.setLineWidth(1);
            ctx.setFontSize(10);
            ctx.setFillStyle('#8a9099');
            for (i = 0; i <= 4; i++) {
                var gy = top + plotH * i / 4;
                ctx.beginPath();
                ctx.moveTo(left, gy);
                ctx.lineTo(w - right, gy);
                ctx.stroke();
                var labelValue = yMax - span * i / 4;
                ctx.fillText(fixed(labelValue, 1), 6, gy + 3);
            }

            for (i = 0; i < result.rows.length; i++) {
                var step = result.rows.length > 6 && i % 2 === 1 ? 0 : 1;
                if (step) {
                    ctx.setFillStyle('#646a73');
                    ctx.fillText(result.rows[i].year, xAt(i) - 14, h - 10);
                }
            }

            function drawSeries(getter, color, dashed) {
                ctx.beginPath();
                ctx.setStrokeStyle(color);
                ctx.setLineWidth(dashed ? 1.5 : 2.5);
                if (ctx.setLineDash) {
                    if (dashed) ctx.setLineDash([5, 4]);
                    else ctx.setLineDash([]);
                }
                for (var k = 0; k < result.rows.length; k++) {
                    var px = xAt(k);
                    var py = yAt(getter(result.rows[k]));
                    if (k === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();
                if (ctx.setLineDash) ctx.setLineDash([]);
                if (!dashed) {
                    for (var j = 0; j < result.rows.length; j++) {
                        ctx.beginPath();
                        ctx.setFillStyle(color);
                        ctx.arc(xAt(j), yAt(getter(result.rows[j])), 3, 0, 2 * Math.PI);
                        ctx.fill();
                    }
                }
            }

            drawSeries(function (r) { return r.boundaryC; }, '#c53030', true);
            drawSeries(function (r) { return r.required; }, '#d97706', false);
            drawSeries(function (r) { return r.attained; }, '#1769e0', false);

            var lastIndex = result.rows.length - 1;
            var lastY = yAt(result.rows[lastIndex].attained);
            ctx.setFillStyle('#1769e0');
            ctx.setFontSize(11);
            ctx.fillText('2030 ' + fixed(result.rows[lastIndex].attained, 1),
                Math.min(xAt(lastIndex) - 28, w - right - 62), Math.max(12, lastY - 8));

            ctx.draw();
        }).exec();
    },

    goBack: function () {
        wx.navigateBack();
    },

    goHistory: function () {
        wx.navigateTo({ url: '/pages/history/history' });
    }
});
