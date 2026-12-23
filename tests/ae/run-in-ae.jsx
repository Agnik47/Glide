/*
 * Glide in-AE integration test.
 * Run with:  AfterFX.exe -r "D:\AE-Extensions\Glide\tests\ae\run-in-ae.jsx"
 * Creates a temporary comp, exercises the host API against real keyframes,
 * compares AE's own valueAtTime() with the expected curve, removes the comp,
 * and writes a report next to this file (ae-report.txt).
 */
(function () {
  var here = new File($.fileName).parent;
  var report = [];
  var failures = 0;
  var log = function (s) { report.push(s); };
  var check = function (name, ok, detail) {
    if (!ok) failures++;
    log((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  (" + detail + ")" : ""));
  };

  // --- reference bezier (same maths as src/shared/bezier.ts) -------------
  function bez(t, p1, p2) { var u = 1 - t; return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t; }
  function solveT(x, x1, x2) {
    var lo = 0, hi = 1, t = x;
    for (var i = 0; i < 60; i++) { var v = bez(t, x1, x2); if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    return t;
  }
  function evaluate(c, x) { return bez(solveT(x, c[0], c[2]), c[1], c[3]); }
  function maxErr(c, progressAt) {
    var worst = 0;
    for (var i = 1; i < 20; i++) {
      var x = i / 20;
      var e = Math.abs(progressAt(x) - evaluate(c, x));
      if (e > worst) worst = e;
    }
    return worst;
  }

  var ext = new File(here.parent.parent.fsName + "/dist/cep/jsx/index.js");
  $.evalFile(ext);
  var host = $["com.glide.panel"];
  if (!host) { log("FAIL  host namespace not found"); }

  var proj = app.project;
  log("Project: " + (proj.file ? proj.file.fsName : "(unsaved)") + ", items before: " + proj.numItems);

  var itemsBefore = proj.numItems;
  var comp = proj.items.addComp("Glide Test (temp)", 500, 500, 1, 4, 30);
  comp.openInViewer();

  function freshLayer(name) {
    for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    // Shape layers create no project items, so nothing is left behind.
    var l = comp.layers.addShape();
    l.name = name;
    l.selected = false;
    return l;
  }
  function selectKeys(prop, keys) {
    for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    for (var k = 0; k < keys.length; k++) prop.setSelectedAtKey(keys[k], true);
  }
  var T0 = 0.5, T1 = 1.5;
  function progress1D(prop, a, b) {
    return function (x) { return (prop.valueAtTime(T0 + x * (T1 - T0), true) - a) / (b - a); };
  }

  var C = [0.7, 0.1, 0.3, 0.95];
  var BACK_OUT = [0.34, 1.56, 0.64, 1];
  var EXPO_OUT = [0.16, 1, 0.3, 1];

  try {
    // 1. Opacity (1D)
    var L1 = freshLayer("opacity");
    var op = L1.property("ADBE Transform Group").property("ADBE Opacity");
    op.setValueAtTime(T0, 0); op.setValueAtTime(T1, 100);
    selectKeys(op, [1, 2]);
    var r = host.glideApplyEase(C, "both");
    check("1D apply returns ok", r.ok && r.keys === 2, r.error || ("keys " + r.keys));
    var e = maxErr(C, progress1D(op, 0, 100));
    check("1D opacity follows curve", e < 0.01, "max err " + e.toFixed(4));

    // 1b. read back
    var rd = host.glideReadEase();
    var rdOk = rd.ok && Math.abs(rd.curve[0] - C[0]) < 0.01 && Math.abs(rd.curve[1] - C[1]) < 0.01 &&
      Math.abs(rd.curve[2] - C[2]) < 0.01 && Math.abs(rd.curve[3] - C[3]) < 0.01;
    check("read-back matches applied curve", rdOk, rd.ok ? rd.curve.join(", ") : rd.error);

    // 1c. decreasing values
    var L1b = freshLayer("opacity-down");
    var op2 = L1b.property("ADBE Transform Group").property("ADBE Opacity");
    op2.setValueAtTime(T0, 90); op2.setValueAtTime(T1, 10);
    selectKeys(op2, [1, 2]);
    host.glideApplyEase(EXPO_OUT, "both");
    e = maxErr(EXPO_OUT, progress1D(op2, 90, 10));
    check("1D decreasing value follows Expo Out", e < 0.01, "max err " + e.toFixed(4));

    // 2. Overshoot on rotation
    var L2 = freshLayer("rotation");
    var rot = L2.property("ADBE Transform Group").property("ADBE Rotate Z");
    rot.setValueAtTime(T0, 0); rot.setValueAtTime(T1, 90);
    selectKeys(rot, [1, 2]);
    host.glideApplyEase(BACK_OUT, "both");
    e = maxErr(BACK_OUT, progress1D(rot, 0, 90));
    var peak = 0;
    for (var i = 0; i <= 40; i++) peak = Math.max(peak, rot.valueAtTime(T0 + i / 40, true));
    check("overshoot (Back Out) follows curve", e < 0.01, "max err " + e.toFixed(4) + ", peak " + peak.toFixed(1));

    // 3. Scale (multi-dimensional, non-spatial), different change per axis
    var L3 = freshLayer("scale");
    var sc = L3.property("ADBE Transform Group").property("ADBE Scale");
    sc.setValueAtTime(T0, [0, 20, 100]); sc.setValueAtTime(T1, [100, 60, 100]);
    selectKeys(sc, [1, 2]);
    host.glideApplyEase(C, "both");
    var ex = maxErr(C, function (x) { return (sc.valueAtTime(T0 + x, true)[0] - 0) / 100; });
    var ey = maxErr(C, function (x) { return (sc.valueAtTime(T0 + x, true)[1] - 20) / 40; });
    check("scale X follows curve", ex < 0.01, "max err " + ex.toFixed(4));
    check("scale Y follows curve", ey < 0.01, "max err " + ey.toFixed(4));

    // 4. Position (spatial), straight path
    var L4 = freshLayer("position");
    var pos = L4.property("ADBE Transform Group").property("ADBE Position");
    pos.setValueAtTime(T0, [50, 50]); pos.setValueAtTime(T1, [350, 450]);
    selectKeys(pos, [1, 2]);
    host.glideApplyEase(C, "both");
    e = maxErr(C, function (x) {
      var v = pos.valueAtTime(T0 + x, true);
      return Math.sqrt((v[0] - 50) * (v[0] - 50) + (v[1] - 50) * (v[1] - 50)) / 500;
    });
    check("spatial position (straight) follows curve", e < 0.01, "max err " + e.toFixed(4));

    // 5. Position along a curved motion path
    var L5 = freshLayer("position-curved");
    var pc = L5.property("ADBE Transform Group").property("ADBE Position");
    pc.setValueAtTime(T0, [50, 250]); pc.setValueAtTime(T1, [450, 250]);
    pc.setSpatialTangentsAtKey(1, [0, 0, 0], [100, -250, 0]);
    pc.setSpatialTangentsAtKey(2, [-100, -250, 0], [0, 0, 0]);
    // arc-length table of the motion path
    var P0 = [50, 250], P1 = [150, 0], P2 = [350, 0], P3 = [450, 250];
    var table = [], total = 0, prev = P0;
    for (var s = 0; s <= 2000; s++) {
      var t = s / 2000, u = 1 - t;
      var pt = [u*u*u*P0[0] + 3*u*u*t*P1[0] + 3*u*t*t*P2[0] + t*t*t*P3[0],
                u*u*u*P0[1] + 3*u*u*t*P1[1] + 3*u*t*t*P2[1] + t*t*t*P3[1]];
      total += Math.sqrt((pt[0]-prev[0])*(pt[0]-prev[0]) + (pt[1]-prev[1])*(pt[1]-prev[1]));
      table.push({ p: pt, len: total }); prev = pt;
    }
    selectKeys(pc, [1, 2]);
    host.glideApplyEase(C, "both");
    e = maxErr(C, function (x) {
      var v = pc.valueAtTime(T0 + x, true), best = 1e9, bl = 0;
      for (var q = 0; q < table.length; q++) {
        var d = (table[q].p[0]-v[0])*(table[q].p[0]-v[0]) + (table[q].p[1]-v[1])*(table[q].p[1]-v[1]);
        if (d < best) { best = d; bl = table[q].len; }
      }
      return bl / total;
    });
    check("spatial position (curved path) follows curve", e < 0.015, "max err " + e.toFixed(4));

    // 6. Separated dimensions (X Position)
    var L6 = freshLayer("separated");
    var P = L6.property("ADBE Transform Group").property("ADBE Position");
    P.dimensionsSeparated = true;
    var px = L6.property("ADBE Transform Group").property("ADBE Position_0");
    px.setValueAtTime(T0, 0); px.setValueAtTime(T1, 400);
    selectKeys(px, [1, 2]);
    host.glideApplyEase(BACK_OUT, "both");
    e = maxErr(BACK_OUT, progress1D(px, 0, 400));
    check("separated X Position overshoots correctly", e < 0.01, "max err " + e.toFixed(4));

    // 7. Colour (effect parameter)
    var L7 = freshLayer("color");
    var fill = L7.property("ADBE Effect Parade").addProperty("ADBE Fill");
    var col = fill.property("ADBE Fill-0002");
    col.setValueAtTime(T0, [0, 0, 0, 1]); col.setValueAtTime(T1, [1, 0.5, 0, 1]);
    selectKeys(col, [1, 2]);
    log("      colour ease dims: " + col.keyInTemporalEase(1).length);
    host.glideApplyEase(C, "both");
    e = maxErr(C, function (x) { return col.valueAtTime(T0 + x, true)[0]; });
    check("colour follows curve", e < 0.015, "max err " + e.toFixed(4));

    // 8. Mask path (non-numeric)
    var L8 = freshLayer("mask");
    var mask = L8.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
    var mp = mask.property("ADBE Mask Shape");
    var s1 = new Shape(); s1.vertices = [[0, 0], [100, 0], [100, 100], [0, 100]]; s1.closed = true;
    var s2 = new Shape(); s2.vertices = [[200, 0], [300, 0], [300, 100], [200, 100]]; s2.closed = true;
    mp.setValueAtTime(T0, s1); mp.setValueAtTime(T1, s2);
    selectKeys(mp, [1, 2]);
    host.glideApplyEase(C, "both");
    e = maxErr(C, function (x) { return mp.valueAtTime(T0 + x, true).vertices[0][0] / 200; });
    check("mask path follows curve", e < 0.015, "max err " + e.toFixed(4));

    // 9. Modes: "out" leaves key 2's in-ease alone
    var L9 = freshLayer("modes");
    var o9 = L9.property("ADBE Transform Group").property("ADBE Opacity");
    o9.setValueAtTime(T0, 0); o9.setValueAtTime(T1, 100); o9.setValueAtTime(T1 + 1, 0);
    var before = o9.keyInTemporalEase(2)[0].influence;
    selectKeys(o9, [1]);
    r = host.glideApplyEase(C, "out");
    check("out mode: one key changed", r.ok && r.keys === 1, r.error || ("keys " + r.keys));
    check("out mode: neighbour in-ease untouched", Math.abs(o9.keyInTemporalEase(2)[0].influence - before) < 1e-6);
    selectKeys(o9, [2]);
    r = host.glideApplyEase(C, "both");
    check("both mode on a lone key eases both sides", r.ok && Math.abs(o9.keyInTemporalEase(2)[0].influence - (1 - C[2]) * 100) < 0.01 &&
      Math.abs(o9.keyOutTemporalEase(2)[0].influence - C[0] * 100) < 0.01);

    // 10. Errors
    for (var j = 1; j <= comp.numLayers; j++) comp.layer(j).selected = false;
    r = host.glideApplyEase(C, "both");
    check("no selection gives a friendly error", !r.ok && r.error.length > 0, r.error);

    // 11. Animation preset: Pop In style, two layers, stagger 5 frames
    var A = freshLayer("anim-a"), B = freshLayer("anim-b");
    A.property("ADBE Transform Group").property("ADBE Scale").setValue([80, 80, 100]);
    comp.time = 1;
    for (var j2 = 1; j2 <= comp.numLayers; j2++) comp.layer(j2).selected = false;
    A.selected = true; B.selected = true;
    var pop = {
      id: "pop", name: "Pop In", rest: "end",
      tracks: [{ path: ["ADBE Transform Group", "ADBE Scale"], label: "Scale", mode: "mul",
        keys: [{ t: 0, v: [0, 0, 100], c: [0.2, 0.8, 0.3, 1] }, { t: 0.3, v: [110, 110, 100], c: [0.4, 0, 0.2, 1] }, { t: 0.5, v: [100, 100, 100] }] }]
    };
    r = host.glideApplyAnim(pop, { stagger: 5, timeScale: 1, replace: true });
    check("animation preset applies", r.ok && r.keys === 6, r.error || ("keys " + r.keys));
    var sa = A.property("ADBE Transform Group").property("ADBE Scale");
    var sb = B.property("ADBE Transform Group").property("ADBE Scale");
    var firstSel = sa.numKeys === 3 ? sa : sb, other = firstSel === sa ? sb : sa;
    check("relative scale keeps layer's own rest scale (80)", Math.abs(sa.keyValue(3)[0] - 80) < 1e-6 && Math.abs(sa.keyValue(2)[0] - 88) < 1e-6,
      "A keys: " + sa.keyValue(1)[0] + " / " + sa.keyValue(2)[0] + " / " + sa.keyValue(3)[0]);
    var dtStart = Math.abs(sb.keyTime(1) - sa.keyTime(1));
    check("stagger offsets second layer by 5 frames", Math.abs(dtStart - 5 / 30) < 1e-4, "offset " + dtStart.toFixed(4));

    // 12. Capture, then apply to another layer
    var src = freshLayer("capture-src");
    var so = src.property("ADBE Transform Group").property("ADBE Opacity");
    so.setValueAtTime(2, 0); so.setValueAtTime(2.5, 100);
    for (var j3 = 1; j3 <= comp.numLayers; j3++) comp.layer(j3).selected = false;
    src.selected = true;
    so.setSelectedAtKey(1, true); so.setSelectedAtKey(2, true);
    host.glideApplyEase(EXPO_OUT, "both");
    var cap = host.glideCaptureAnim("Fade Expo", true, "end");
    check("capture returns a preset", cap.ok && cap.preset.tracks.length === 1, cap.error || "");
    var dst = freshLayer("capture-dst");
    dst.property("ADBE Transform Group").property("ADBE Opacity").setValue(50);
    for (var j4 = 1; j4 <= comp.numLayers; j4++) comp.layer(j4).selected = false;
    dst.selected = true;
    comp.time = 3;
    r = host.glideApplyAnim(cap.preset, { stagger: 0, timeScale: 2, replace: true });
    var dop = dst.property("ADBE Transform Group").property("ADBE Opacity");
    check("captured animation lands at CTI, time-scaled x2", r.ok && dop.numKeys === 2 && Math.abs(dop.keyTime(2) - 4) < 1e-4,
      r.error || ("keys " + dop.numKeys + ", t2 " + (dop.numKeys > 1 ? dop.keyTime(2) : "-")));
    e = maxErr(EXPO_OUT, function (x) { return dop.valueAtTime(3 + x * 1, true) / 50; });
    check("captured ease survives retiming and new values", e < 0.01, "max err " + e.toFixed(4));
  } catch (err) {
    failures++;
    log("FAIL  exception: " + err.toString() + " (line " + err.line + ")");
  }

  comp.remove();
  log("Project items after cleanup: " + proj.numItems + " (before: " + itemsBefore + ")");
  log(failures === 0 ? "ALL PASSED" : failures + " FAILURE(S)");

  var out = new File(here.fsName + "/ae-report.txt");
  out.encoding = "UTF-8";
  out.open("w");
  out.write(report.join("\n"));
  out.close();
})();
