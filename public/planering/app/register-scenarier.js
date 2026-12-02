var RegisterScenarier = (function () {
    function kopia(v) { return JSON.parse(JSON.stringify(v)); }
    function matcha(p, register) {
        return register.find(function (r) { return r.nyckel === p.id || (p.projektnr && r.projektnr === p.projektnr); }) ||
            register.find(function (r) { return Register.slug(r.namn) === Register.slug(p.namn); });
    }
    function franMotor(p) {
        return { nyckel: 'eget:' + crypto.randomUUID(), projektnr: p.projektnr || null, namn: p.namn,
            status: 'kandidat', kalla: 'eget', typ: p.typ || '', grupp: p.grupp || 'underhall',
            kategori: p.kategori || 'Ombyggnad', aktiveringsar: p.aktiveringsar || null,
            sats: p.sats, ib_varde: p.ib_varde || 0, aktiverbart: p.aktiverbart || 0,
            i_avskr_modell: !!p.iAvskrModell, spend: kopia(p.spend || {}), hyra: p.hyra || null,
            kommentar: p.kommentar || '', fastighet: '', forvaltningsomrade: '', klumpsumma: false, extern_nyckel: null, extern_data: null };
    }
    function valFranProjekt(projekt, register, egna) {
        var val = {};
        (projekt || []).forEach(function (p) {
            var r = matcha(p, register.concat(egna));
            if (!r) {
                r = franMotor(p);
                egna.push(r);
            }
            var o = { aktiv: p.aktiv !== false };
            ['spend', 'hyra', 'aktiveringsar', 'aktiverbart', 'sats', 'kategori', 'grupp', 'iAvskrModell', 'ib_varde'].forEach(function (k) {
                if (k === 'spend' && r.nyckel === 'spec:ovriga-inv-bestandet')
                    return;
                var rv = k === 'iAvskrModell' ? r.i_avskr_modell : r[k];
                var lika = k === 'spend'
                    ? Object.keys(Object.assign({}, p.spend, r.spend)).every(function (y) { return Number(p.spend[y] || 0) === Number(r.spend[y] || 0); })
                    : JSON.stringify(p[k] == null ? null : p[k]) === JSON.stringify(rv == null ? null : rv);
                if (!lika)
                    o[k] = kopia(p[k] == null ? null : p[k]);
            });
            val[r.nyckel] = o;
        });
        return val;
    }
    function sakerhetskopiera(storage) {
        var nyckel = 'plan_ekplan_v2_fore_projektval';
        if (storage.getItem(nyckel))
            return false;
        var ra = storage.getItem('plan_ekplan_v2');
        if (!ra)
            return false;
        storage.setItem(nyckel, ra);
        storage.setItem('plan_scenario_backup_notis', '1');
        return true;
    }
    function migrera(s, register) {
        if (s.id === 'bas' || s.id === 'budget-original' || s.las || s.projektval || !register.length)
            return;
        s.egnaProjekt = s.egnaProjekt || [];
        s.projektval = valFranProjekt(s.indata.projekt, register, s.egnaProjekt);
        s.ovrigVolym = kopia(s.indata.ovrig_volym || {});
    }
    function los(s, register, ar, bas) {
        if (!s.projektval)
            return;
        if (!register.length) {
            if (bas && !(s.indata.projekt || []).length)
                s.indata.projekt = kopia(bas.projekt || []);
            s.registerNotiser = ['Projektregistret kunde inte läsas. Basplanens projekt används tills registret är tillgängligt.'];
            delete s.indata.ovrig_volym_avraknad;
            return;
        }
        s.ovrigVolym = s.ovrigVolym || kopia(s.indata.ovrig_volym || {});
        ar.forEach(function (y) { if (s.ovrigVolym[y] == null)
            s.ovrigVolym[y] = (s.indata.ovrig_volym || {})[y] || 0; });
        var u = Register.losProjektval(register.concat(s.egnaProjekt || []), s.projektval, ar, { ovrigVolym: s.ovrigVolym || {} });
        s.indata.projekt = u.projekt;
        s.indata.ovrig_volym = kopia(s.ovrigVolym || {});
        s.indata.ovrig_volym_avraknad = u.ovrigVolym;
        s.registerNotiser = u.notiser;
    }
    function andraVolym(s, fore, efter) {
        if (!s.projektval)
            return;
        s.ovrigVolym = s.ovrigVolym || kopia(fore || {});
        Object.keys(efter || {}).forEach(function (y) {
            if (efter[y] !== (fore || {})[y])
                s.ovrigVolym[y] = efter[y];
        });
    }
    function backupNotis(storage) {
        if (!storage.getItem('plan_scenario_backup_notis'))
            return false;
        storage.removeItem('plan_scenario_backup_notis');
        return true;
    }
    function egetScenario(s) { return s.id !== 'bas' && s.id !== 'budget-original' && String(s.id).indexOf('reg-') !== 0; }
    function konverteraDiff(s, bas, version, modell) {
        if (!egetScenario(s) || s.diffVersion === 1)
            return false;
        s.diff = modell.scenarioDiff(bas, s.indata, !!s.projektval);
        s.diffVersion = 1;
        s.basplanVersion = version;
        return true;
    }
    function appliceraDiff(s, bas, modell) {
        if (!egetScenario(s) || s.diffVersion !== 1)
            return;
        if (!s.diff) {
            delete s.diffVersion;
            s.indata = modell.kopia(bas);
            if (s.projektval)
                s.ovrigVolym = kopia(bas.ovrig_volym || {});
            return;
        }
        s.indata = modell.migreraIndata(modell.kombineraIndata(bas, [{ namn: s.namn, diff: s.diff }]).indata, !!s.projektval);
        if (s.projektval)
            s.ovrigVolym = kopia(s.indata.ovrig_volym || {});
    }
    function sparaDiff(s, bas, modell) {
        if (!egetScenario(s))
            return;
        s.diff = modell.scenarioDiff(bas, s.indata, !!s.projektval);
        s.diffVersion = 1;
    }
    function sakerhetskopieraDiff(storage) {
        var nyckel = 'plan_ekplan_v2_fore_basplandiff';
        if (storage.getItem(nyckel))
            return false;
        var ra = storage.getItem('plan_ekplan_v2');
        if (!ra)
            return false;
        storage.setItem(nyckel, ra);
        storage.setItem('plan_scenario_backup_notis', '1');
        return true;
    }
    function kopieraScenario(s) {
        var ut = { indata: kopia(s.indata) };
        ['projektval', 'egnaProjekt', 'ovrigVolym'].forEach(function (k) { if (s[k])
            ut[k] = kopia(s[k]); });
        return ut;
    }
    function kombinera(bas, delar, register, ar, modell) {
        var ut = modell.kombineraIndata(bas, delar);
        if (!register.length || !delar.some(function (s) { return !!s.projektval; }))
            return ut;
        var egna = [], basval = valFranProjekt(bas.projekt, register, egna), val = {}, rort = {};
        Object.keys(basval).forEach(function (k) { val[k] = { aktiv: basval[k].aktiv }; });
        delar.forEach(function (s) {
            var v = s.projektval || valFranProjekt(s.indata.projekt, register, egna);
            Object.keys(v).forEach(function (k) {
                if (!val[k])
                    val[k] = { aktiv: false };
                Object.keys(v[k]).forEach(function (falt) {
                    if (falt === 'aktiv' && basval[k] && v[k][falt] === basval[k][falt])
                        return;
                    var stig = k + '.' + falt;
                    if (rort[stig])
                        ut.konflikter.push({ falt: 'projektval.' + stig, forra: rort[stig], nya: s.namn });
                    rort[stig] = s.namn;
                    val[k][falt] = kopia(v[k][falt]);
                });
            });
            (s.egnaProjekt || []).forEach(function (p) { if (!egna.some(function (e) { return e.nyckel === p.nyckel; }))
                egna.push(kopia(p)); });
        });
        ut.projektval = val;
        ut.egnaProjekt = egna;
        ut.ovrigVolym = kopia(ut.indata.ovrig_volym || {});
        los(ut, register, ar);
        return ut;
    }
    function skaLagra(s) { return s.id !== "budget-original" && String(s.id).indexOf("reg-") !== 0; }
    function lagring(s) {
        var ind = kopia(s.indata);
        delete ind.ovrig_volym_avraknad;
        if (s.projektval) {
            delete ind.projekt;
            ind.ovrig_volym = kopia(s.ovrigVolym || {});
        }
        return ind;
    }
    return { backupNotis: backupNotis, egetScenario: egetScenario, konverteraDiff: konverteraDiff, appliceraDiff: appliceraDiff, sparaDiff: sparaDiff, sakerhetskopieraDiff: sakerhetskopieraDiff, kopieraScenario: kopieraScenario, kombinera: kombinera, skaLagra: skaLagra, sakerhetskopiera: sakerhetskopiera, andraVolym: andraVolym, migrera: migrera, los: los, lagring: lagring, valFranProjekt: valFranProjekt };
})();
