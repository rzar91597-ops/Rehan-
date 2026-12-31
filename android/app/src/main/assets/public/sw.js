/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a38018fc3d0418e5322c76e79d30018c"
  }, {
    "url": "pwa-512x512.png",
    "revision": "71d1a583a799cda19def8d8a49185411"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a2740affa0f74e6e1113a1667f6f38c4"
  }, {
    "url": "offline-sw.js",
    "revision": "e3fa727c08355ee0f771120801f0da5d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "b14ca4a6652172b578821a15596bdc7f"
  }, {
    "url": "index.html",
    "revision": "9541a76356d82e7c8357e24066ba5976"
  }, {
    "url": "icon.svg",
    "revision": "dd991286359bb229483b1c855671b6bc"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "242e245fa4410ecf360dc91e778de12e"
  }, {
    "url": "assets/index-Cslqbjim.css",
    "revision": null
  }, {
    "url": "assets/index-ByqI6f8W.js",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000b9d88211a5635564922a7007_624d984b.png",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000360c9211a8480525559cfe49_cfa06b44.png",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000360c9211a8480525559cfe49__1__decfccab.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261231-080318_3c795422.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261231-010307_551c8010.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261231-005212_ff3154d4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261231-005000_45187f38.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-211528_af768106.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-202525_a0e13614.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-201813_f53217fc.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-201429_54c74350.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-093829_7e17d4a8.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-003832_35d9b4ae.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-002725_ac6bffc7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261230-002328_545aa785.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261229-234835_d96a18ac.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261229-233925_16670121.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261229-232142_1624dfd9.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261229-230120_8d61fd3a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261228-190129_dd44d9b5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261228-185649_2ffe1889.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261228-145315_545f971f.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261228-142739_27e9648d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261228-133940_e76a638d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-145658_77dfd516.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-143532_b958659e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261206-135644_11cc65e8.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261205-155437_7a506d21.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Screenshot_20261202-203228_2263f53c.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "242e245fa4410ecf360dc91e778de12e"
  }, {
    "url": "icon.svg",
    "revision": "dd991286359bb229483b1c855671b6bc"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a2740affa0f74e6e1113a1667f6f38c4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "71d1a583a799cda19def8d8a49185411"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a38018fc3d0418e5322c76e79d30018c"
  }, {
    "url": "manifest.webmanifest",
    "revision": "b14ca4a6652172b578821a15596bdc7f"
  }], {
    "ignoreURLParametersMatching": [/^source$/, /^view$/, /^v$/]
  });
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/live/, /^\/auth\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
