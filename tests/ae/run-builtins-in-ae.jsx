/*
 * Applies every built-in animation preset (exported to builtin-anims.json)
 * to fresh shape layers in a temporary comp, then removes the comp.
 * Writes builtins-report.txt next to this file.
 */
(function () {
  var here = new File($.fileName).parent;
  var report = [], failures = 0;
  var check = function (name, ok, detail) {
    if (!ok) failures++;
    report.push((ok ? "PASS  " : "FAIL  ") + name + (detail ? "  (" + detail + ")" : ""));
  };
  $.evalFile(new File(here.parent.parent.fsName + "/dist/cep/jsx/index.js"));
  var host = $["com.glide.panel"];
  var jf = new File(here.fsName + "/builtin-anims.json");
  jf.encoding = "UTF-8"; jf.open("r"); var presets = JSON.parse(jf.read()); jf.close();

  var proj = app.project, before = proj.numItems;
  var comp = proj.items.addComp("Glide Builtins (temp)", 1920, 1080, 1, 6, 30);
  comp.openInViewer();
  var deselect = function () { for (var i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false; };
  try {
    for (var p = 0; p < presets.length; p++) {
      var pr = presets[p];
      var L = comp.layers.addShape(); L.name = pr.name;
      L.property("ADBE Transform Group").property("ADBE Scale").setValue([80, 80, 100]);
      L.property("ADBE Transform Group").property("ADBE Position").setValue([400, 300, 0]);
      deselect(); L.selected = true; comp.time = 1;
      var r = host.glideApplyAnim(pr, { stagger: 0, timeScale: 1, replace: true });
      // after an in-animation the layer must be back at its rest values
      var tr = L.property("ADBE Transform Group");
      var end = 1 + 3;
      var ok = r.ok && r.keys > 0;
      var detail = r.error || (r.keys + " keys" + (r.warnings.length ? ", warn: " + r.warnings[0] : ""));
      if (ok && pr.rest === "end") {
        var sc = tr.property("ADBE Scale").valueAtTime(end, false);
        var ps = tr.property("ADBE Position").valueAtTime(end, false);
        var op = tr.property("ADBE Opacity").valueAtTime(end, false);
        ok = Math.abs(sc[0] - 80) < 1e-3 && Math.abs(ps[0] - 400) < 1e-3 && Math.abs(ps[1] - 300) < 1e-3 && Math.abs(op - 100) < 1e-3;
        detail += ", rest: scale " + sc[0].toFixed(2) + " pos " + ps[0].toFixed(1) + "," + ps[1].toFixed(1) + " opacity " + op.toFixed(1);
        if (pr.id === "b-blur-in") {
          var fx = L.property("ADBE Effect Parade").property("ADBE Gaussian Blur 2");
          ok = ok && fx && fx.property("ADBE Gaussian Blur 2-0001").valueAtTime(1, false) === 40 && fx.property("ADBE Gaussian Blur 2-0001").valueAtTime(end, false) === 0;
          detail += ", blur effect added";
        }
      }
      check(pr.name, ok, detail);
    }
    // Slide Up on a layer with separated position dimensions
    var S = comp.layers.addShape(); S.name = "separated";
    var P = S.property("ADBE Transform Group").property("ADBE Position");
    P.dimensionsSeparated = true;
    S.property("ADBE Transform Group").property("ADBE Position_1").setValue(500);
    deselect(); S.selected = true; comp.time = 2;
    var slide = null;
    for (var q = 0; q < presets.length; q++) if (presets[q].id === "b-slide-up") slide = presets[q];
    var r2 = host.glideApplyAnim(slide, { stagger: 0, timeScale: 1, replace: true });
    var py = S.property("ADBE Transform Group").property("ADBE Position_1");
    check("Slide Up on separated X/Y", r2.ok && py.numKeys === 2 && Math.abs(py.keyValue(1) - 620) < 1e-3 && Math.abs(py.keyValue(2) - 500) < 1e-3,
      r2.error || ("Y keys " + py.numKeys + ": " + (py.numKeys ? py.keyValue(1) + " -> " + py.keyValue(py.numKeys) : "")));
    // Re-applying an in-animation must not compound (replace keys + rest read at the end)
    var R = comp.layers.addShape(); R.name = "reapply";
    R.property("ADBE Transform Group").property("ADBE Scale").setValue([50, 50, 100]);
    deselect(); R.selected = true; comp.time = 0.5;
    var pop = null;
    for (var k = 0; k < presets.length; k++) if (presets[k].id === "b-pop-in") pop = presets[k];
    host.glideApplyAnim(pop, { stagger: 0, timeScale: 1, replace: true });
    host.glideApplyAnim(pop, { stagger: 0, timeScale: 1, replace: true });
    var rs = R.property("ADBE Transform Group").property("ADBE Scale");
    check("re-applying Pop In doesn't compound", rs.numKeys === 3 && Math.abs(rs.keyValue(3)[0] - 50) < 1e-3 && Math.abs(rs.keyValue(2)[0] - 55) < 1e-3,
      rs.numKeys + " keys, " + rs.keyValue(1)[0] + " / " + rs.keyValue(2)[0] + " / " + rs.keyValue(rs.numKeys)[0]);
  } catch (e) {
    failures++; report.push("FAIL  exception: " + e + " (line " + e.line + ")");
  }
  comp.remove();
  report.push("Project items: " + proj.numItems + " (before: " + before + ")");
  report.push(failures ? failures + " FAILURE(S)" : "ALL PASSED");
  var f = new File(here.fsName + "/builtins-report.txt"); f.encoding = "UTF-8"; f.open("w"); f.write(report.join("\n")); f.close();
})();
