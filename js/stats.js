/* Visitor counting for The Hair Lounge by Nickita.
   Deliberately invisible: nothing is drawn on the page, nothing is stored
   that identifies anyone, and a failure here must never affect the site.
   One flag in localStorage marks "this browser has already been counted
   today", so visitors are counted once a day while page views count every
   time. */
(function () {
  var ENDPOINT = "https://us-central1-thl-3cdd0.cloudfunctions.net/recordVisit";

  try {
    // Never count the owner's own stats page.
    if (/\/stats(\.html)?$/i.test(location.pathname)) return;

    var today = new Date().toLocaleDateString("en-CA");
    var key = "thl_seen_" + today;
    var firstToday = false;

    try {
      if (!localStorage.getItem(key)) {
        firstToday = true;
        localStorage.setItem(key, "1");
        // Tidy up previous days so this never grows without bound.
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (k && k.indexOf("thl_seen_") === 0 && k !== key) localStorage.removeItem(k);
        }
      }
    } catch (e) {
      // Private browsing or blocked storage: still count the view.
    }

    // Send "/" for the homepage however it was reached, so "/" and
    // "/index.html" do not land in two separate buckets on the server.
    var path = location.pathname.replace(/\/index\.html?$/i, "/");

    var url = ENDPOINT +
      "?p=" + encodeURIComponent(path) +
      (firstToday ? "&u=1" : "");

    // keepalive so the request survives the visitor navigating away.
    if (window.fetch) {
      fetch(url, { method: "GET", mode: "cors", keepalive: true, cache: "no-store" })
        .catch(function () {});
    } else {
      new Image().src = url;
    }
  } catch (e) {
    /* counting must never break the page */
  }
})();
