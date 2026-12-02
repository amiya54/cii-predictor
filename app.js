const { cloud } = require('./utils/cloud');

App({
    globalData: {
        appName: 'CII 碳强度预测',
        ciiResult: null,
        ciiRecord: null,
    },

    ensureSession() {
        if (!this.sessionPromise) {
            this.sessionPromise = cloud.auth.getSession();
        }
        return this.sessionPromise;
    },

    resetSession() {
        this.sessionPromise = null;
    },
});
