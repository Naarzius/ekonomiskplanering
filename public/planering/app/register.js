var Register = (function () {
    const OVRIGA_INV_NYCKEL = "spec:ovriga-inv-bestandet";
    const STATUSNAMN = {
        forstudie: "Förstudie",
        kandidat: "Kandidat",
        beslutad: "Beslutad",
        pagaende: "Pågående",
        avslutad: "Avslutad",
        utgatt: "Utgått",
    };
    function lagerFor(p) {
        if (p.status === "avslutad" || p.status === "utgatt")
            return "dolda";
        if (p.klumpsumma)
            return "klumpsummor";
        if (p.status === "pagaende")
            return "pagaende";
        if (p.status === "beslutad")
            return "beslutade";
        return "planerade";
    }
    function slug(s) {
        return s
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
    }
    function standardval(register, variant) {
        const val = {};
        const kopplade = new Set(register.filter((p) => p.status !== "avslutad" && p.status !== "utgatt").map((p) => p.extern_nyckel).filter(Boolean));
        for (const p of register) {
            const lager = lagerFor(p);
            if (lager === "dolda")
                continue;
            if (kopplade.has(p.nyckel)) {
                val[p.nyckel] = { aktiv: false };
                continue;
            }
            if (lager === "planerade") {
                if (variant === "aktuell_extern")
                    val[p.nyckel] = { aktiv: p.status === "kandidat" && !kopplade.has(p.nyckel) };
                continue;
            }
            val[p.nyckel] = { aktiv: true };
        }
        return val;
    }
    function serie(v, ar) {
        var _a;
        const ut = {};
        for (const y of ar)
            ut[y] = Number((_a = v === null || v === void 0 ? void 0 : v[y]) !== null && _a !== void 0 ? _a : 0) || 0;
        return ut;
    }
    function losProjektval(register, val, ar, opts = {}) {
        var _a, _b, _c, _d, _e, _f, _g;
        const klumpRegel = opts.klumpRegel !== false;
        const ovrigVolym = serie(opts.ovrigVolym, ar);
        const notiser = [];
        const projekt = [];
        const planerad = Object.fromEntries(ar.map((y) => [y, 0]));
        for (const p of register) {
            const o = val[p.nyckel];
            if (!o)
                continue;
            const spend = serie((_a = o.spend) !== null && _a !== void 0 ? _a : p.spend, ar);
            if (o.aktiv && lagerFor(p) === "planerade") {
                for (const y of ar)
                    planerad[y] = ((_b = planerad[y]) !== null && _b !== void 0 ? _b : 0) + Math.max(0, (_c = spend[y]) !== null && _c !== void 0 ? _c : 0);
            }
            projekt.push({
                id: p.nyckel,
                namn: p.namn,
                projektnr: p.projektnr,
                typ: p.typ,
                grupp: o.grupp ?? p.grupp,
                kategori: o.kategori ?? p.kategori,
                aktiv: o.aktiv,
                kalla: p.kalla,
                spend,
                ib_varde: Number(o.ib_varde ?? p.ib_varde) || 0,
                aktiverbart: Number(o.aktiverbart ?? p.aktiverbart) || 0,
                aktiveringsar: o.aktiveringsar !== undefined ? o.aktiveringsar : p.aktiveringsar,
                sats: Number(o.sats ?? p.sats ?? 0.021),
                iAvskrModell: o.iAvskrModell ?? p.i_avskr_modell,
                hyra: o.hyra !== undefined ? o.hyra : p.hyra,
                kommentar: p.kommentar ?? "",
            });
        }
        let klumpRest = null;
        const klump = projekt.find((p) => p.id === OVRIGA_INV_NYCKEL);
        if (klumpRegel) {
            klumpRest = {};
            const over = [];
            for (const y of ar) {
                const fore = (klump === null || klump === void 0 ? void 0 : klump.aktiv) ? Math.max(0, (_e = klump.spend[y]) !== null && _e !== void 0 ? _e : 0) : 0;
                const volym = Math.max(0, (_f = ovrigVolym[y]) !== null && _f !== void 0 ? _f : 0);
                const plan = (_g = planerad[y]) !== null && _g !== void 0 ? _g : 0;
                const rest = Math.max(0, fore - plan);
                ovrigVolym[y] = Math.max(0, volym - Math.max(0, plan - fore));
                if (plan > fore + volym)
                    over.push(y);
                if (klump === null || klump === void 0 ? void 0 : klump.aktiv)
                    klump.spend[y] = rest;
                klumpRest[y] = rest;
            }
            if (over.length)
                notiser.push(`De planerade projekten överstiger klumpsumman och antagen övrig volym ${over.join(", ")}. Överskottet läggs ovanpå planen.`);
        }
        return { projekt, klumpRest, notiser, ovrigVolym };
    }
    return { losProjektval, standardval, lagerFor, slug };
})();
