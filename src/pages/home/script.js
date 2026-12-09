(function(){
  if(window.__hwhHomeBooted) return;
  function boot(){
    if(window.__hwhHomeBooted) return;
    var root = document.getElementById('hwh');
    if(!root) return;
    window.__hwhHomeBooted = true;
    try {
      var root = document.getElementById('hwh');
      if(!root || root.dataset.hwhInit) return;
      root.dataset.hwhInit = '1';

      var props = window.HWH_CONFIG || {};
      var useSpot = props.spotlight !== false;
      var useNet = props.heroNetwork !== false;
      var subtle = props.motionLevel === 'subtle';
      var mqReduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
      var reduced = (mqReduce && mqReduce.matches) || subtle;
      var canHover = !window.matchMedia || window.matchMedia('(hover:hover) and (pointer:fine)').matches;
      var narrow = Math.min(window.innerWidth, window.screen ? window.screen.width : 9999) <= 760;
      var conn = navigator.connection || {};
      var thrifty = conn.saveData === true || /^(slow-2g|2g|3g)$/.test(conn.effectiveType || '');
      var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function(f){ return setTimeout(f, 16); };

      /* ---------- hero background video ----------
         Skipped on phones, metered connections and reduced-motion: the mesh
         gradient underneath is a complete background on its own. */
      var mesh = root.querySelector('.hwh-hero-mesh');
      if(mesh && !reduced && !narrow && !thrifty){
        var vid = document.createElement('video');
        vid.className = 'hwh-hero-vid';
        vid.autoplay = true; vid.muted = true; vid.defaultMuted = true; vid.loop = true;
        vid.playsInline = true; vid.preload = 'auto'; vid.tabIndex = -1;
        vid.setAttribute('muted',''); vid.setAttribute('playsinline',''); vid.setAttribute('aria-hidden','true');
        vid.disablePictureInPicture = true;
        ['/assets/wp-content/uploads/2026/02/0209.webm'].forEach(function(u){
          var src = document.createElement('source'); src.src = u; src.type = 'video/webm'; vid.appendChild(src);
        });
        var play = function(){ var p = vid.play(); if(p && p.catch) p.catch(function(){}); };
        var drop = function(){ if(vid.parentNode) vid.parentNode.removeChild(vid); mesh.classList.remove('has-video'); };
        vid.addEventListener('error', drop, {once:true});
        vid.addEventListener('loadeddata', function(){ mesh.classList.add('has-video'); play(); }, {once:true});
        vid.addEventListener('stalled', function(){ setTimeout(function(){ if(vid.readyState < 2) drop(); }, 6000); }, {once:true});
        document.addEventListener('visibilitychange', function(){ if(!document.hidden && vid.paused) play(); });
        mesh.insertBefore(vid, mesh.querySelector('.hwh-hero-veil'));
      }

      /* partner logo that fails to load falls back to its typeset wordmark */
      root.querySelectorAll('.hwh-pl img').forEach(function(img){
        var swap = function(){
          var t = document.createElement('span');
          t.className = 'hwh-pl-text';
          t.textContent = img.getAttribute('alt') || '';
          if(img.parentNode) img.parentNode.replaceChild(t, img);
        };
        if(img.complete && img.naturalWidth === 0) swap();
        else img.addEventListener('error', swap, {once:true});
      });

      /* ---------- seamless logo marquee ----------
         The duplicate half is decorative: hidden from assistive tech and removed
         from the tab order so the same 25 logos are not announced twice. */
      var track = root.querySelector('#hwh-trust-track');
      if(track && !track.dataset.hwhCloned){
        track.dataset.hwhCloned = '1';
        var originals = Array.prototype.slice.call(track.children);
        var ghost = document.createDocumentFragment();
        originals.forEach(function(n){
          var c = n.cloneNode(true);
          c.setAttribute('aria-hidden','true');
          if(c.tagName === 'A') c.setAttribute('tabindex','-1');
          c.querySelectorAll('a,[tabindex]').forEach(function(k){ k.setAttribute('tabindex','-1'); });
          c.removeAttribute('data-tip');
          ghost.appendChild(c);
        });
        track.appendChild(ghost);

        /* Two drive modes for one strip.

           Pointer devices keep the CSS transform: cheap, compositor-only, and
           hover pauses it. Touch devices — and anyone with reduced motion — get
           a scroll-driven strip instead, because a transform cannot be grabbed:
           with the animation off, a phone would show two logos and hide the
           other twenty-three with no way to reach them. */
        var marquee = track.parentNode;
        var swipe = reduced || !window.matchMedia('(hover:hover)').matches;

        if(swipe){
          marquee.classList.add('is-swipe');
          track.classList.add('is-swipe');

          var half = 0, auto = null, held = false, idle = null;
          var measure = function(){
            half = track.scrollWidth / 2;
            /* park one pixel in, so the backward wrap below can tell "the user
               dragged past the start" from "the strip just loaded" */
            if(half > 2 && marquee.scrollLeft < 1) marquee.scrollLeft = 1;
          };
          measure();
          if(window.ResizeObserver) new ResizeObserver(measure).observe(track);

          /* keep the loop seamless: the second half is a copy, so crossing it
             rewinds by exactly one copy and nothing visibly jumps */
          var wrap = function(){
            if(half < 2) return;
            if(marquee.scrollLeft >= half) marquee.scrollLeft -= half;
            else if(marquee.scrollLeft <= 0) marquee.scrollLeft += half;
          };
          marquee.addEventListener('scroll', wrap, {passive:true});

          if(!reduced){
            var last = 0;
            var step = function(now){
              auto = requestAnimationFrame(step);
              if(held) { last = now; return; }
              if(!last) last = now;
              var dt = Math.min(now - last, 64);
              last = now;
              marquee.scrollLeft += dt * 0.055;   /* ~55px/s, matched to the CSS rate */
              wrap();
            };
            var run = function(){ if(!auto){ last = 0; auto = requestAnimationFrame(step); } };
            var halt = function(){ if(auto){ cancelAnimationFrame(auto); auto = null; } };

            /* a finger on the strip takes over; the drift resumes once it settles */
            var hold = function(){ held = true; clearTimeout(idle); };
            var release = function(){ if(!held) return; clearTimeout(idle); idle = setTimeout(function(){ held = false; }, 1400); };
            marquee.addEventListener('touchstart', hold, {passive:true});
            marquee.addEventListener('pointerdown', hold, {passive:true});
            marquee.addEventListener('touchend', release, {passive:true});
            marquee.addEventListener('touchcancel', release, {passive:true});
            marquee.addEventListener('pointerup', release, {passive:true});
            marquee.addEventListener('scroll', release, {passive:true});

            if('IntersectionObserver' in window){
              var live = false, onScreen = false;
              new IntersectionObserver(function(en){
                en.forEach(function(x){
                  onScreen = x.isIntersecting;
                  if(onScreen){ live = true; run(); } else if(live){ halt(); }
                });
              }, {threshold:0}).observe(marquee);
              document.addEventListener('visibilitychange', function(){
                if(document.hidden) halt(); else if(onScreen) run();
              });
            } else {
              run();
              document.addEventListener('visibilitychange', function(){ document.hidden ? halt() : run(); });
            }
          }
        } else {
          /* one rate on every screen: the strip is far wider at 2560px than at
             1024px, so a fixed duration would crawl on one and race on the other */
          var pace = function(){
            var w = track.scrollWidth / 2;
            if(w > 10) track.style.animationDuration = Math.round(w / 100) + 's';
          };
          pace();
          if(window.ResizeObserver) new ResizeObserver(pace).observe(track);

          /* a marquee scrolled past is still compositing — pause it off-screen.
             Only ever pause after the observer has proven it reports intersections,
             for the same reason the reveals wait: a frame that never reports would
             otherwise leave the strip frozen. */
          if('IntersectionObserver' in window){
            var seen = false;
            new IntersectionObserver(function(en){
              en.forEach(function(x){
                if(x.isIntersecting){ seen = true; track.style.animationPlayState = ''; }
                else if(seen){ track.style.animationPlayState = 'paused'; }
              });
            }, {threshold:0}).observe(track);
          }
        }
      }

      /* ---------- scroll reveal ----------
         The hidden state is set by JS, and only after the observer has proven it
         runs. No JS, a stalled observer or a re-render can never blank a section. */
      var reveals = Array.prototype.slice.call(root.querySelectorAll('.reveal'));
      function show(el){ el.style.opacity = ''; el.style.transform = ''; el.classList.add('hwh-in'); }
      if('IntersectionObserver' in window && !reduced){
        var armed = false;
        var io = new IntersectionObserver(function(entries){
          var sees = false, k;
          for(k=0;k<entries.length;k++){ if(entries[k].isIntersecting){ sees = true; break; } }
          /* Arm only once the observer has reported a real intersection. In a
             backgrounded or zero-size frame it reports nothing, and hiding on
             that signal is what blanks a page. Seeing something proves it works. */
          if(!armed && sees){
            armed = true;
            var vh = window.innerHeight || document.documentElement.clientHeight;
            reveals.forEach(function(el){
              if(el.classList.contains('hwh-in')) return;
              if(el.getBoundingClientRect().top > vh * 0.92){ el.style.opacity = '0'; el.style.transform = 'translateY(26px)'; }
            });
          }
          entries.forEach(function(e){ if(e.isIntersecting){ show(e.target); io.unobserve(e.target); } });
        }, {threshold:0.12, rootMargin:'0px 0px -8% 0px'});
        reveals.forEach(function(el){ io.observe(el); });
      } else { reveals.forEach(show); }

      /* cursor spotlight on cards */
      if(useSpot && canHover){
        var spotEl = null, spotX = 0, spotY = 0, spotQueued = false;
        root.addEventListener('pointermove', function(e){
          if(e.pointerType && e.pointerType !== 'mouse') return;
          var el = e.target && e.target.closest ? e.target.closest('.hwh-spot') : null;
          if(!el) return;
          spotEl = el; spotX = e.clientX; spotY = e.clientY;
          if(spotQueued) return;
          spotQueued = true;
          raf(function(){
            spotQueued = false;
            if(!spotEl) return;
            var r = spotEl.getBoundingClientRect();
            if(!r.width || !r.height) return;
            spotEl.style.setProperty('--mx', ((spotX - r.left) / r.width * 100).toFixed(1) + '%');
            spotEl.style.setProperty('--my', ((spotY - r.top) / r.height * 100).toFixed(1) + '%');
          });
        }, {passive:true});
      }

      /* magnetic primary CTAs */
      if(!reduced && canHover){
        root.querySelectorAll('.hwh-magnet').forEach(function(btn){
          var queued = false, mx = 0, my = 0;
          btn.addEventListener('pointermove', function(e){
            mx = e.clientX; my = e.clientY;
            if(queued) return;
            queued = true;
            raf(function(){
              queued = false;
              var r = btn.getBoundingClientRect();
              if(!r.width) return;
              var dx = (mx - (r.left + r.width/2)) / r.width;
              var dy = (my - (r.top + r.height/2)) / r.height;
              btn.style.transform = 'translate(' + (dx*9).toFixed(1) + 'px,' + (dy*7 - 2).toFixed(1) + 'px)';
            });
          }, {passive:true});
          var reset = function(){ btn.style.transform = ''; };
          btn.addEventListener('pointerleave', reset);
          btn.addEventListener('blur', reset);
        });
      }

      if(!reduced){
        var bar = document.createElement('div');
        bar.className = 'hwh-progress';
        bar.setAttribute('aria-hidden','true');
        root.appendChild(bar);

        var hero = root.querySelector('.hwh-hero');
        var ticking = false;
        var pending = reveals.slice();

        function onScroll(){
          if(ticking) return;
          ticking = true;
          raf(function(){
            ticking = false;
            var vh = window.innerHeight || document.documentElement.clientHeight;

            if(pending.length){
              var keep = [];
              for(var i=0;i<pending.length;i++){
                var el = pending[i];
                if(el.classList.contains('hwh-in')) continue;
                var bb = el.getBoundingClientRect();
                if(bb.bottom < 0 || bb.top < vh * 0.92) show(el); else keep.push(el);
              }
              pending = keep;
            }

            var r = root.getBoundingClientRect();
            var total = r.height - vh;
            var scrolled = Math.min(Math.max(-r.top, 0), Math.max(total, 1));
            bar.style.transform = 'scaleX(' + (total > 0 ? (scrolled / total).toFixed(4) : 0) + ')';
            if(hero) hero.classList.toggle('is-scrolled', (window.scrollY || window.pageYOffset) > 80);
          });
        }
        window.addEventListener('scroll', onScroll, {passive:true});
        window.addEventListener('resize', onScroll, {passive:true});
        window.addEventListener('orientationchange', onScroll, {passive:true});
        /* a frame requested while the tab is hidden never resolves — unstick on return */
        document.addEventListener('visibilitychange', function(){ if(!document.hidden){ ticking = false; onScroll(); } });
        onScroll();

        /* count-up on stats */
        function easeOut(t){ return 1 - Math.pow(1 - t, 3); }
        function animateCount(node){
          var raw = node.getAttribute('data-count') || node.textContent;
          var m = raw.match(/^([^\d]*)(\d[\d,\.]*)(.*)$/);
          if(!m){ node.textContent = raw; return; }
          var prefix = m[1], numStr = m[2], suffix = m[3];
          var target = parseFloat(numStr.replace(/,/g,''));
          var decimals = (numStr.split('.')[1] || '').length;
          var dur = 1100, t0 = null;
          node.setAttribute('aria-label', raw);
          function frame(ts){
            if(t0 === null) t0 = ts;
            var p = Math.min((ts - t0)/dur, 1);
            node.textContent = prefix + (target * easeOut(p)).toFixed(decimals) + suffix;
            if(p < 1) raf(frame); else node.textContent = raw;
          }
          raf(frame);
        }
        if('IntersectionObserver' in window){
          var cio = new IntersectionObserver(function(es){
            es.forEach(function(e){ if(e.isIntersecting){ animateCount(e.target); cio.unobserve(e.target); } });
          }, {threshold:0.6});
          root.querySelectorAll('[data-count]').forEach(function(n){ cio.observe(n); });
        }
      }

      /* ---------- hover card on client logos ----------
         Pointer-only affordance. Every logo that has one is already a real link,
         so keyboard and touch users reach the same case study without it. */
      if(canHover){
        var tip = document.createElement('div');
        tip.className = 'hwh-tip';
        tip.setAttribute('role','presentation');
        tip.setAttribute('aria-hidden','true');
        root.appendChild(tip);

        var hideTimer = null, overTip = false, overEl = false;
        function scheduleHide(){
          clearTimeout(hideTimer);
          hideTimer = setTimeout(function(){
            if(!overTip && !overEl) tip.classList.remove('is-on','is-card');
          }, 180);
        }
        function place(x, y){
          var w = tip.offsetWidth || 260;
          var pad = 12;
          var min = w/2 + pad, max = (document.documentElement.clientWidth || window.innerWidth) - w/2 - pad;
          tip.style.left = Math.max(min, Math.min(x, max)) + 'px';
          tip.style.top = Math.max(y, tip.offsetHeight + pad) + 'px';
        }
        tip.addEventListener('mouseenter', function(){ overTip = true; clearTimeout(hideTimer); });
        tip.addEventListener('mouseleave', function(){ overTip = false; scheduleHide(); });

        /* GenDD mark inside the award card: its own click target */
        root.querySelectorAll('.hwh-gendd-mark').forEach(function(el){
          var go = function(ev){ ev.preventDefault(); ev.stopPropagation(); window.location.href = el.getAttribute('data-href'); };
          el.addEventListener('click', go);
          el.addEventListener('keydown', function(ev){ if(ev.key === 'Enter' || ev.key === ' ') go(ev); });
        });

        root.querySelectorAll('[data-tip]').forEach(function(el){
          var url = el.getAttribute('href');
          var isCase = el.classList.contains('hwh-tlogo--cs') && url;
          el.addEventListener('mouseenter', function(e){
            overEl = true;
            clearTimeout(hideTimer);
            if(isCase){
              var img = el.getAttribute('data-cs-img');
              var html = '';
              if(img){
                html += '<span class="hwh-tip-media"><img src="' + img + '" alt="" loading="lazy" decoding="async">' +
                        '<span class="hwh-tip-play"><i class="ti ti-arrow-up-right"></i></span></span>';
              }
              html += '<span class="hwh-tip-cta"><span>View case study</span><i class="ti ti-arrow-right"></i></span>';
              tip.innerHTML = html;
              tip.classList.add('is-card');
              var r = el.getBoundingClientRect();
              place(r.left + r.width/2, r.top);
            } else {
              tip.classList.remove('is-card');
              tip.textContent = el.getAttribute('data-tip') || '';
              place(e.clientX, e.clientY);
            }
            tip.classList.add('is-on');
          });
          el.addEventListener('mousemove', function(e){ if(!isCase) place(e.clientX, e.clientY); }, {passive:true});
          el.addEventListener('mouseleave', function(){ overEl = false; scheduleHide(); });
        });
        window.addEventListener('scroll', function(){
          if(tip.classList.contains('is-on')){ overEl = false; overTip = false; tip.classList.remove('is-on','is-card'); }
        }, {passive:true});
      }

      /* ---------- interactive network texture in the hero ---------- */
      var canvas = root.querySelector('#hwh-hero-net');
      var heroEl = root.querySelector('.hwh-hero');
      if(useNet && canvas && heroEl && canvas.getContext && !reduced && !thrifty){
        var ctx = canvas.getContext('2d', {alpha:true});
        var W = 0, H = 0, nodes = [], loop = null, visible = false;
        var mouse = {x:-9999, y:-9999, active:false};
        var TEAL = '58,189,188';

        function dpr(){ return Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2); }
        function resize(){
          var r = heroEl.getBoundingClientRect();
          if(r.width < 2 || r.height < 2) return;
          var pw = W, ph = H;
          W = r.width; H = r.height;
          var d = dpr();
          canvas.width = Math.floor(W * d); canvas.height = Math.floor(H * d);
          canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
          ctx.setTransform(d, 0, 0, d, 0, 0);
          /* a phone hiding its URL bar changes height only — rescale, don't reshuffle */
          if(nodes.length && pw && Math.abs(W - pw) < 2){
            var sy = ph ? H / ph : 1;
            for(var i=0;i<nodes.length;i++){ nodes[i].y *= sy; }
            return;
          }
          seed();
        }
        function seed(){
          var target = Math.round((W * H) / (narrow ? 34000 : 20000));
          var count = Math.max(24, Math.min(narrow ? 40 : 76, target));
          nodes = [];
          for(var i=0;i<count;i++){
            nodes.push({x:Math.random()*W, y:Math.random()*H, vx:(Math.random()-0.5)*0.26, vy:(Math.random()-0.5)*0.26, r:Math.random()*1.6+1});
          }
        }
        function step(){
          ranAFrame = true;
          if(!W || !H){ loop = sched(step); return; }
          ctx.clearRect(0, 0, W, H);
          var LINK = narrow ? 110 : 140, PULL = 180, LINK2 = LINK*LINK, PULL2 = PULL*PULL, i, j;
          for(i=0;i<nodes.length;i++){
            var n = nodes[i];
            n.x += n.vx; n.y += n.vy;
            if(n.x < 0 || n.x > W) n.vx *= -1;
            if(n.y < 0 || n.y > H) n.vy *= -1;
            if(mouse.active){
              var ax = mouse.x - n.x, ay = mouse.y - n.y, am = Math.sqrt(ax*ax + ay*ay);
              if(am < PULL && am > 0.1){ var f = (1 - am/PULL) * 0.5; n.x += (ax/am)*f; n.y += (ay/am)*f; }
            }
            ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI*2);
            ctx.fillStyle = 'rgba(' + TEAL + ',0.5)'; ctx.fill();
          }
          for(i=0;i<nodes.length;i++){
            for(j=i+1;j<nodes.length;j++){
              var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y, q = dx*dx + dy*dy;
              if(q < LINK2){
                var d = Math.sqrt(q);
                ctx.strokeStyle = 'rgba(' + TEAL + ',' + ((1 - d/LINK) * 0.3).toFixed(3) + ')';
                ctx.lineWidth = 0.7;
                ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
              }
            }
            if(mouse.active){
              var mx = nodes[i].x - mouse.x, my = nodes[i].y - mouse.y, mq = mx*mx + my*my;
              if(mq < PULL2){
                var md = Math.sqrt(mq);
                ctx.strokeStyle = 'rgba(' + TEAL + ',' + ((1 - md/PULL) * 0.5).toFixed(3) + ')';
                ctx.lineWidth = 0.9;
                ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
              }
            }
          }
          loop = sched(step);
        }
        /* Same guard as the reveals and the marquee: a document that boots hidden
           and never fires a visibility transition would otherwise never schedule
           a frame, leaving the hero mesh with no network over it. So the first
           run is unconditional; only once a visibilitychange has actually been
           observed does document.hidden get a say in pausing.

           A hidden document also suspends requestAnimationFrame outright, so a
           scheduled frame can simply never arrive. The watchdog below notices
           that and switches the loop to a timer, which keeps running. */
        var vizSeen = false, ranAFrame = false, timed = false;
        function sched(fn){ return timed ? setTimeout(fn, 32) : raf(fn); }
        function start(){
          if(loop || !visible || (vizSeen && document.hidden)) return;
          loop = sched(step);
          if(!ranAFrame && !timed){
            setTimeout(function(){
              if(ranAFrame || !loop || !visible) return;
              timed = true;
              (window.cancelAnimationFrame || clearTimeout)(loop);
              loop = setTimeout(step, 0);
            }, 500);
          }
        }
        function stop(){ if(loop){ (timed ? clearTimeout : (window.cancelAnimationFrame || clearTimeout))(loop); loop = null; } }

        if(canHover){
          heroEl.addEventListener('pointermove', function(e){
            if(e.pointerType && e.pointerType !== 'mouse') return;
            var r = heroEl.getBoundingClientRect();
            mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; mouse.active = true;
          }, {passive:true});
          heroEl.addEventListener('pointerleave', function(){ mouse.active = false; mouse.x = mouse.y = -9999; });
        }

        var rt = null;
        var onResize = function(){ clearTimeout(rt); rt = setTimeout(resize, 160); };
        if('ResizeObserver' in window){ new ResizeObserver(onResize).observe(heroEl); }
        else { window.addEventListener('resize', onResize, {passive:true}); }
        window.addEventListener('orientationchange', onResize, {passive:true});
        document.addEventListener('visibilitychange', function(){ vizSeen = true; if(document.hidden) stop(); else start(); });

        if('IntersectionObserver' in window){
          new IntersectionObserver(function(en){
            en.forEach(function(x){ visible = x.isIntersecting; if(visible) start(); else stop(); });
          }, {threshold:0}).observe(heroEl);
        } else { visible = true; }

        resize();
        visible = true;
        start();
      }


      /* motion preference can change mid-session */
      if(mqReduce && mqReduce.addEventListener){
        mqReduce.addEventListener('change', function(e){
          if(e.matches) reveals.forEach(show);
        });
      }
    } catch(err){
      if(window.console && console.warn) console.warn('[hwh] enhancement skipped:', err);
    }
  }
  if(document.readyState === 'loading'){ document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
  window.addEventListener('load', boot);
  if(window.jQuery){ jQuery(window).on('elementor/frontend/init', boot); }
})();
;
window._googlesitekit = window._googlesitekit || {};
window._googlesitekit.contentEvents = {"postID":15878,"isReadableSinglePost":false,"hasVimeoEmbed":false,"wordCount":0,"estimatedReadTimeSeconds":0,"isLastPageOfMultiPagePost":false,"readTimeThresholdPercent":85,"minimumReadTimeSeconds":5};
//# sourceURL=googlesitekit-events-provider-content-events-js-before
;
/* ---------- Featured work: orbit showreel ----------
   Case cards orbit a glowing core on a tilted ellipse in a continuous loop:
   cards in front grow, sharpen and pass over the core; cards behind shrink,
   dim and pass under it. The core counts which case is in front. Hover pauses,
   drag spins (with inertia), keyboard focus brings a card to the front.
   Without JS, under reduced motion, or below 860px it stays the card grid. */
(function(){
  function initOrbit(){
    var el = document.querySelector('[data-hwh-orbit]');
    if(!el || el.dataset.orbitInit) return;
    el.dataset.orbitInit = '1';
    var cards = Array.prototype.slice.call(el.querySelectorAll('.hwh-ccard'));
    var N = cards.length; if(N < 2) return;
    var svg = el.querySelector('.hwh-orbit-svg');
    var rings = svg ? svg.querySelectorAll('ellipse') : [];
    var sats = Array.prototype.slice.call(el.querySelectorAll('.hwh-orbit-sat'));
    var core = el.querySelector('.hwh-orbit-core');
    var numEl = el.querySelector('.hwh-orbit-num');
    var cliEl = el.querySelector('.hwh-orbit-client');
    var totEl = el.querySelector('.hwh-orbit-count span');
    var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : function(f){ return setTimeout(function(){ f(Date.now()); }, 16); };
    var TAU = Math.PI * 2, SEG = TAU / N, HALF_PI = Math.PI / 2;
    var REV = 34000;                       /* ms per full revolution */
    var BASE = TAU / REV;                  /* rad per ms */
    function pad(n){ return (n < 9 ? '0' : '') + (n + 1); }
    if(totEl) totEl.textContent = '/ ' + (N < 10 ? '0' : '') + N;

    var live = false, running = false, visible = false, introAt = 0, introDone = false;
    var W = 0, H = 0, cardW = 250, cardH = 240, rx = 400, ry = 150;
    var angle = HALF_PI, vel = -BASE, last = 0, front = -1;
    var hovered = -1, focused = -1;
    var boost = cards.map(function(){ return 0; });
    var zs = cards.map(function(){ return -1; });
    var mx = 0, my = 0, pmx = 0, pmy = 0, rect = null;
    var drag = null, suppressClick = false;
    var MAXV = 0.009;                      /* fling cap, rad per ms */
    function clampV(v){ return Math.max(-MAXV, Math.min(MAXV, v)); }
    var SATS = [[1, 1, 1.0, 0], [1, 1, 1.0, Math.PI], [1.13, 1.26, -0.55, 1.2], [0.66, 0.6, 1.6, 2.4]];

    function wantLive(){
      if(mqReduce && mqReduce.matches) return false;
      var host = el.parentElement || el;
      return host.clientWidth >= 860;
    }

    function layout(){
      W = el.clientWidth;
      cardW = Math.max(210, Math.min(250, W * 0.195));
      el.style.setProperty('--orb-card', cardW + 'px');
      cardH = 0;
      cards.forEach(function(c){ cardH = Math.max(cardH, c.offsetHeight); });
      rx = Math.min(W / 2 - cardW * 0.42, 580);
      ry = rx * 0.46;
      var coreD = Math.max(188, Math.min(220, rx * 0.4));
      H = Math.round(2 * (ry + cardH / 2 + 28));
      el.style.setProperty('--orb-h', H + 'px');
      el.style.setProperty('--orb-core', coreD + 'px');
      if(svg){
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
        var spec = [[1.13, 1.26], [1, 1], [0.66, 0.6]];
        for(var k = 0; k < rings.length && k < 3; k++){
          rings[k].setAttribute('cx', W / 2); rings[k].setAttribute('cy', H / 2);
          rings[k].setAttribute('rx', rx * spec[k][0]); rings[k].setAttribute('ry', ry * spec[k][1]);
        }
      }
    }

    function swap(node, text){
      if(!node) return;
      node.textContent = text;
      node.classList.remove('is-swap'); void node.offsetWidth; node.classList.add('is-swap');
    }
    function setFront(i){
      if(i === front) return;
      if(front >= 0 && cards[front]) cards[front].classList.remove('is-front');
      front = i;
      cards[i].classList.add('is-front');
      var c = cards[i].querySelector('.hwh-ccard-client');
      swap(numEl, pad(i));
      swap(cliEl, c ? c.textContent : '');
    }

    function nearest(target){
      var d = ((target - angle) % TAU + TAU) % TAU;
      if(d > Math.PI) d -= TAU;
      return angle + d;
    }

    function frame(now){
      if(!running) return;
      var dt = last ? Math.min(64, now - last) : 16; last = now;

      /* intro: cards spiral out of the core into orbit */
      var p = 1;
      if(!introDone){
        if(!introAt) introAt = now;
        p = Math.min(1, (now - introAt) / 1900);
        if(p >= 1) introDone = true;
      }
      var e = 1 - Math.pow(1 - p, 4);

      /* rotation, all frame-synced and time-based so it stays smooth at any
         refresh rate:
         - drag: the orbit follows the pointer through a short smoothing spring;
           its velocity is measured from the rendered motion, not raw events
         - release: that velocity carries on and eases back into the auto spin
           (no hard stop), so a fling coasts and settles naturally
         - hover eases the spin to rest; keyboard focus steers a card to front */
      var prev = angle;
      if(drag && drag.moved){
        angle += (drag.target - angle) * (1 - Math.exp(-dt / 65));
        var inst = (angle - prev) / dt;
        vel += (inst - vel) * (1 - Math.exp(-dt / 50));
      } else if(focused >= 0){
        var tgt = nearest(HALF_PI - focused * SEG);
        angle += (tgt - angle) * (1 - Math.exp(-dt / 160));
        vel = 0;
      } else {
        var autoV = (hovered >= 0 && !drag) ? 0 : -BASE;
        vel += (autoV - vel) * (1 - Math.exp(-dt / 900));
        angle += vel * dt;
      }

      /* soft pointer parallax */
      pmx += (mx - pmx) * 0.06; pmy += (my - pmy) * 0.06;
      var tiltY = ry * (1 + pmy * 0.1), shiftX = pmx * 14;

      var spin = (1 - e) * TAU * 0.9;
      var R = 0.12 + 0.88 * e;
      var best = -2, bestI = 0, t = now / 1000;
      for(var i = 0; i < N; i++){
        var th = angle + i * SEG + spin;
        var s = Math.sin(th), co = Math.cos(th), d = (s + 1) / 2;
        boost[i] += ((i === hovered ? 1 : 0) - boost[i]) * Math.min(1, dt * 0.012);
        var x = rx * co * R + shiftX * d;
        var y = tiltY * s * R + Math.sin(t * 1.1 + i * 1.7) * 5 * e;
        var sc = (0.6 + 0.4 * d) * (0.55 + 0.45 * e) * (1 + 0.07 * boost[i]);
        var rot = -co * 5 * (1 - d * 0.6) * e;
        var c = cards[i];
        c.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + (y - cardH / 2).toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ') rotate(' + rot.toFixed(2) + 'deg)';
        c.style.opacity = ((0.3 + 0.7 * d) * e).toFixed(3);
        var z = 10 + Math.round(d * 80) + (i === hovered ? 30 : 0);
        if(z !== zs[i]){ zs[i] = z; c.style.zIndex = String(z); }
        if(s > best){ best = s; bestI = i; }
      }
      if(e > 0.6) setFront(bestI);

      /* progress until the next case reaches the front */
      var u = (HALF_PI - angle - spin) / SEG;
      if(core) core.style.setProperty('--orb-p', (u - Math.round(u) + 0.5).toFixed(3));

      /* satellites riding the rings */
      for(var k = 0; k < sats.length; k++){
        var sp = SATS[k % SATS.length];
        var a = t * sp[2] * 0.5 + sp[3] - spin;
        var ss = Math.sin(a);
        sats[k].style.transform = 'translate3d(' + (W / 2 + Math.cos(a) * rx * sp[0] * R).toFixed(1) + 'px,' + (H / 2 + ss * ry * sp[1] * R).toFixed(1) + 'px,0) scale(' + (0.6 + 0.5 * (ss + 1) / 2).toFixed(3) + ')';
        sats[k].style.opacity = ((0.3 + 0.7 * (ss + 1) / 2) * e).toFixed(3);
      }

      if(core){
        core.style.transform = 'translate3d(' + (pmx * -8).toFixed(2) + 'px,' + (pmy * -6).toFixed(2) + 'px,0) scale(' + (0.4 + 0.6 * e).toFixed(4) + ')';
        core.style.opacity = Math.min(1, e * 1.6).toFixed(3);
      }

      raf(frame);
    }

    function start(){ if(running || !live || !visible || document.hidden) return; running = true; last = 0; raf(frame); }
    function stop(){ running = false; }

    function enable(){
      live = true;
      el.classList.add('is-live');
      cards.forEach(function(c){ c.classList.remove('reveal'); c.classList.add('hwh-in'); c.style.opacity = '0'; c.style.transform = ''; });
      layout();
      start();
    }
    function disable(){
      live = false; stop();
      el.classList.remove('is-live');
      el.style.removeProperty('--orb-h');
      cards.forEach(function(c){ c.style.transform = ''; c.style.opacity = ''; c.style.zIndex = ''; c.classList.remove('is-front'); });
      front = -1;
    }
    function check(){
      var w = wantLive();
      rect = null;
      if(w && !live) enable(); else if(!w && live) disable(); else if(live) layout();
    }

    /* interaction */
    cards.forEach(function(c, i){
      c.addEventListener('mouseenter', function(){ if(live) hovered = i; });
      c.addEventListener('mouseleave', function(){ if(hovered === i) hovered = -1; });
      /* keyboard focus only: a mouse press also focuses the link, and steering
         on that would yank the orbit as soon as a drag ends */
      c.addEventListener('focus', function(){
        var kb = true;
        try { kb = c.matches(':focus-visible'); } catch(_e){}
        if(live && kb) focused = i;
      });
      c.addEventListener('blur', function(){ if(focused === i) focused = -1; });
      c.addEventListener('click', function(ev){ if(suppressClick){ ev.preventDefault(); ev.stopPropagation(); suppressClick = false; } }, true);
      c.addEventListener('dragstart', function(ev){ if(live) ev.preventDefault(); });
    });
    /* the stage rect is cached (re-read on enter, scroll and resize) so pointer
       moves never force a layout in the middle of the animation */
    function readRect(){ rect = el.getBoundingClientRect(); }
    window.addEventListener('scroll', function(){ rect = null; }, { passive: true });
    el.addEventListener('pointerenter', readRect);
    el.addEventListener('pointermove', function(ev){
      if(!live) return;
      if(!rect) readRect();
      mx = ((ev.clientX - rect.left) / rect.width - 0.5) * 2;
      my = ((ev.clientY - rect.top) / rect.height - 0.5) * 2;
      if(drag){
        if(!drag.moved && Math.abs(ev.clientX - drag.x) > 5){
          drag.moved = true; el.classList.add('is-drag');
          hovered = -1;
          drag.x = ev.clientX; drag.a0 = angle; drag.target = angle;
          try { el.setPointerCapture(ev.pointerId); } catch(_e){}
        }
        if(drag.moved){
          /* the front of the orbit tracks the pointer 1:1 */
          drag.target = drag.a0 - (ev.clientX - drag.x) / (rx || 400);
        }
      }
    });
    el.addEventListener('pointerleave', function(){ mx = 0; my = 0; });
    el.addEventListener('pointerdown', function(ev){
      if(!live || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      drag = { x: ev.clientX, a0: angle, target: angle, moved: false };
    });
    function endDrag(){
      if(!drag) return;
      if(drag.moved){
        suppressClick = true;
        vel = clampV(vel);
        setTimeout(function(){ suppressClick = false; }, 60);
      }
      el.classList.remove('is-drag');
      drag = null;
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('lostpointercapture', endDrag);

    /* horizontal trackpad swipe / shift+wheel spins the orbit; plain vertical
       wheel is left alone so the page still scrolls normally */
    el.addEventListener('wheel', function(ev){
      if(!live) return;
      var dx = ev.deltaX || (ev.shiftKey ? ev.deltaY : 0);
      if(!dx || Math.abs(dx) < Math.abs(ev.shiftKey ? 0 : ev.deltaY)) return;
      ev.preventDefault();
      var unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1;
      vel = clampV(vel - dx * unit / (rx || 400) / 90);
    }, { passive: false });

    if('IntersectionObserver' in window){
      new IntersectionObserver(function(entries){
        visible = entries[0].isIntersecting;
        if(visible) start(); else stop();
      }, { rootMargin: '120px 0px' }).observe(el);
    } else { visible = true; }
    document.addEventListener('visibilitychange', function(){ if(document.hidden) stop(); else start(); });
    var rt; window.addEventListener('resize', function(){ clearTimeout(rt); rt = setTimeout(check, 120); });
    if(mqReduce && mqReduce.addEventListener) mqReduce.addEventListener('change', check);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if(live) layout(); });
    check();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initOrbit);
  else initOrbit();
})();
;
/* ---------- What We Deliver: scroll-driven card stack ----------
   Motion adapted from the "Animated Cards" Jitter template, scrubbed by scroll:
   the stage stays pinned in the middle of the screen while the page scrolls
   through a tall track. Each stretch of scroll drops one card: it lifts and
   tilts, then falls out of the frame with a rotation (a "reason"/"trusted"
   wordmark warps as it goes) while the next card scales forward from the stack.
   Scrolling back up reverses it exactly. The coin cards keep flipping on a timer
   while in front. Reduced motion: cards switch at the same scroll points, no drop. */
(function(){
  function initDeck(){
    var deck = document.querySelector('[data-gx-deck]');
    if(!deck || deck.dataset.deckInit) return;
    deck.dataset.deckInit = '1';
    var track = deck.querySelector('.gx-deck-track');
    var cards = Array.prototype.slice.call(deck.querySelectorAll('.gx-deck-card'));
    var countEl = deck.querySelector('.gx-deck-count');
    var bigN = deck.querySelector('.gx-deck-big-n');
    var bigLabel = deck.querySelector('.gx-deck-big-label');
    var navItems = Array.prototype.slice.call(deck.querySelectorAll('[data-deck-go]'));
    var N = cards.length; if(!track || N < 2) return;
    var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function reduced(){ return !!(mqReduce && mqReduce.matches); }

    var STEPS = N - 1;                        /* drops: the last card stays in front */
    var PEEK = 20, SHRINK = 0.065;           /* stack offset / scale per depth */
    var LIFT = 0.24;                          /* share of a drop spent on the anticipation lift */
    var FALLS = [[-10, -14], [-4, -9], [-13, -12], [-7, -15], [-3, -8], [-11, -11]];  /* x %, rotate deg */
    var W = 380, H = 418, front = -1, queued = false;

    function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
    function easeOut(x){ return 1 - Math.pow(1 - x, 3); }
    function easeInOut(x){ return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
    function pad(n){ return (n < 9 ? '0' : '') + (n + 1); }

    /* ---- coins: 3D rim + back face, flipping on a timer while in front */
    var coins = cards.map(function(c){
      var coin = c.querySelector('.gx-deck-coin');
      if(!coin || !coin.animate) return null;
      var labels = (coin.getAttribute('data-labels') || '').split(',');
      var faceA = coin.querySelector('.gx-deck-coin-face');
      for(var k = 0; k < 9; k++){
        var rim = document.createElement('span');
        rim.className = 'gx-deck-coin-rim';
        rim.style.transform = 'translateZ(' + (4 - k) + 'px)';
        coin.insertBefore(rim, faceA);
      }
      var faceB = faceA.cloneNode(true);
      faceB.style.transform = 'rotateY(180deg) translateZ(5px)';
      faceA.style.backfaceVisibility = faceB.style.backfaceVisibility = 'hidden';
      coin.appendChild(faceB);
      return { el: coin, labels: labels, faces: [faceA, faceB], angle: 0, idx: 0, timer: 0 };
    });
    function coinStep(co){
      co.idx = (co.idx + 1) % co.labels.length;
      var showing = Math.round(co.angle / 180) % 2;
      co.faces[1 - showing].textContent = co.labels[co.idx];
      var from = co.angle, to = co.angle + 180;
      co.angle = to;
      co.el.animate([{ transform: 'rotateY(' + from + 'deg)' }, { transform: 'rotateY(' + to + 'deg)' }],
        { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    }
    function coinStart(i){ var co = coins[i]; if(!co || reduced()) return; coinStop(i); co.timer = setInterval(function(){ if(!document.hidden) coinStep(co); }, 1150); }
    function coinStop(i){ var co = coins[i]; if(co && co.timer){ clearInterval(co.timer); co.timer = 0; } }

    function setFront(ci){
      if(front >= 0){ cards[front].classList.remove('is-front'); coinStop(front); }
      front = ci;
      var c = cards[ci];
      c.classList.remove('is-front'); void c.offsetWidth; c.classList.add('is-front');
      coinStart(ci);
      cards.forEach(function(card, k){
        card.setAttribute('aria-hidden', k === ci ? 'false' : 'true');
        card.tabIndex = k === ci ? 0 : -1;
      });
      if(countEl) countEl.textContent = pad(ci) + ' / ' + (N < 10 ? '0' : '') + N;
      if(bigN){ bigN.textContent = pad(ci); bigN.classList.remove('is-swap'); void bigN.offsetWidth; bigN.classList.add('is-swap'); }
      if(bigLabel){ var tl = c.querySelector('.gx-deck-title'); if(tl) bigLabel.textContent = tl.textContent; }
      navItems.forEach(function(b, k){
        var on = k === ci;
        b.classList.toggle('is-on', on);
        if(on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    }

    /* index list: jump the page to the scroll point where that card sits in front */
    navItems.forEach(function(b){
      b.addEventListener('click', function(){
        var i = clamp(parseInt(b.getAttribute('data-deck-go'), 10) || 0, 0, N - 1);
        var span = track.offsetHeight - window.innerHeight;
        var p = 0.04 + (i / STEPS) * 0.92 + (i < STEPS ? 0.002 : 0.04);
        var top = window.pageYOffset + track.getBoundingClientRect().top + clamp(p, 0, 1) * span;
        window.scrollTo({ top: Math.round(top), behavior: reduced() ? 'auto' : 'smooth' });
      });
    });

    function measure(){
      W = cards[0].offsetWidth || W; H = cards[0].offsetHeight || H;
      var nav = document.getElementById('hwnav') || document.querySelector('header');
      var nh = nav ? nav.getBoundingClientRect().height : 72;
      deck.style.setProperty('--deck-top', Math.round(clamp(nh, 56, 140) + 12) + 'px');
    }

    function progress(){
      var span = track.offsetHeight - window.innerHeight;
      if(span <= 0) return 0;
      return clamp(-track.getBoundingClientRect().top / span, 0, 1);
    }

    /* ---- carousel ("flow") layout: the front card faces the viewer in the middle; the cards before
       it angle back to the left and the ones after it to the right, in 3D. Scrolling glides the row
       along continuously; the hovered card tilts toward the pointer. */
    var hover = { card: null, x: 0, y: 0 };       /* pointer position over the hovered card, -0.5..0.5 */
    function render(){
      queued = false;
      /* a short dwell at both ends so the first and last cards can be read */
      var s = clamp((progress() - 0.04) / 0.92, 0, 1) * STEPS;
      if(reduced()) s = Math.round(s);
      var narrow = deck.offsetWidth < 620;
      var GAP = narrow ? 0.8 : 0.56, DEPTH = narrow ? 120 : 170, TURN = narrow ? 26 : 30, SHR = 0.16;

      for(var k = 0; k < N; k++){
        var card = cards[k], d = k - s, a = Math.abs(d), sgn = d < 0 ? -1 : 1;
        var near = Math.min(a, 1), far = Math.max(0, a - 1);
        /* the first step does most of the move (out, back and turned); later steps tuck in behind */
        var tx = sgn * (near * GAP + far * 0.16) * W;
        var tz = -(near * DEPTH + far * 60);
        var ry = sgn * near * TURN;                 /* outer edges come forward */
        var sc = 1 - near * SHR - far * 0.05;
        var rx = 0, hy = 0;
        if(hover.card === card && !reduced()){ ry += hover.x * 10; rx = -hover.y * 8; hy = -6; }
        card.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + hy + 'px,' + tz.toFixed(1) + 'px) rotateY(' + ry.toFixed(2) + 'deg) rotateX(' + rx.toFixed(2) + 'deg) scale(' + sc.toFixed(4) + ')';
        /* opaque while in view (dimmed by CSS) so cards never show through each other; the ones
           beyond the neighbours fade out as they tuck in behind */
        card.style.opacity = a <= 1 ? 1 : a < 1.6 ? 1 - (a - 1) / 0.6 : 0;
        card.style.zIndex = 100 - Math.round(a * 10);
        card.style.pointerEvents = a < 1.5 ? 'auto' : 'none';   /* the row's own plane ignores the pointer (theme.css) */
        card.classList.toggle('is-side', a >= 0.5);
      }

      var shown = clamp(Math.round(s), 0, N - 1);
      if(shown !== front) setFront(shown);
      deck.style.setProperty('--deck-p', (s / STEPS).toFixed(4));
      deck.classList.toggle('is-end', s >= STEPS - 0.02);
    }
    /* a side card brings itself to the front instead of following its link */
    cards.forEach(function(c, i){
      c.addEventListener('click', function(e){
        if(i === front) return;
        e.preventDefault();
        if(navItems[i]) navItems[i].click();
      });
    });
    /* light layer on every card: a soft wash, a lit rim and ripple rings, all centred on the pointer */
    cards.forEach(function(c){
      var l = document.createElement('span');
      l.className = 'gx-deck-light'; l.setAttribute('aria-hidden', 'true');
      l.innerHTML = '<i></i><i></i><i></i>';
      c.appendChild(l);
    });
    /* hover light: the glow and ripples follow the pointer (--gx-mx / --gx-my), the card tilts */
    if(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches){
      cards.forEach(function(c){
        c.addEventListener('pointermove', function(e){
          var r = c.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          c.style.setProperty('--gx-mx', (px * 100).toFixed(1) + '%');
          c.style.setProperty('--gx-my', (py * 100).toFixed(1) + '%');
          hover.card = c; hover.x = clamp(px - 0.5, -0.5, 0.5); hover.y = clamp(py - 0.5, -0.5, 0.5);
          c.classList.add('is-lit');
          request();
        });
        c.addEventListener('pointerleave', function(){
          c.classList.remove('is-lit');
          if(hover.card === c){ hover.card = null; request(); }
        });
      });
    }
    function request(){ if(!queued){ queued = true; requestAnimationFrame(render); } }

    deck.style.setProperty('--deck-steps', STEPS);
    deck.classList.add('is-ready');
    deck.classList.add('gx-deck--flow');   /* carousel layout; theme.css styles it, theme.js skips the old focus view */
    measure();
    render();
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', function(){ measure(); request(); });
    if(mqReduce && mqReduce.addEventListener) mqReduce.addEventListener('change', request);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ measure(); request(); });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDeck);
  else initDeck();
})();

/* ---------- Hero headline: playful letter swaps ----------
   Both characters arrive with the headline as the page loads, then take turns swapping into
   a character and back: the "A" becomes a hexagon character and each "o" a
   round face on legs. Every other letter keeps its normal font. Hovering one
   of those letters swaps it too. Paused while the hero is off screen or the
   tab is hidden; skipped entirely under reduced motion. */
(function(){
  var HEX = '<svg class="gx-hl-critter" viewBox="0 0 110 140" aria-hidden="true">' +
    '<g class="gx-hl-limbs" fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path class="gx-hl-arm gx-hl-arm--l" d="M22 48 C12 40 8 28 9 14 M9 14 l-6 -4 M9 14 l0 -8 M9 14 l6 -5"/>' +
      '<path class="gx-hl-arm gx-hl-arm--r" d="M88 48 C98 40 102 28 101 14 M101 14 l6 -4 M101 14 l0 -8 M101 14 l-6 -5"/>' +
      '<path class="gx-hl-leg gx-hl-leg--l" d="M44 100 L41 131 L32 134"/>' +
      '<path class="gx-hl-leg gx-hl-leg--r" d="M66 100 L69 131 L78 134"/>' +
    '</g>' +
    '<g class="gx-hl-body">' +
      '<path class="gx-hl-shape" d="M55 24 L90 44 L90 84 L55 104 L20 84 L20 44 Z" stroke-width="7" stroke-linejoin="round"/>' +
      '<g class="gx-hl-face"><circle class="gx-hl-eye" cx="44" cy="58" r="4.4"/><circle class="gx-hl-eye" cx="66" cy="58" r="4.4"/>' +
      '<path d="M42 70 Q55 85 68 70" fill="none" stroke-width="5" stroke-linecap="round"/></g>' +
    '</g></svg>';
  var ROUND = '<svg class="gx-hl-critter gx-hl-critter--round" viewBox="0 0 110 140" aria-hidden="true">' +
    '<g class="gx-hl-limbs" fill="none" stroke="currentColor" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path class="gx-hl-leg gx-hl-leg--l" d="M46 100 L44 131 L35 134"/>' +
      '<path class="gx-hl-leg gx-hl-leg--r" d="M64 100 L67 131 L76 134"/>' +
    '</g>' +
    '<g class="gx-hl-body">' +
      '<circle class="gx-hl-shape" cx="55" cy="67" r="37"/>' +
      '<g class="gx-hl-face"><circle class="gx-hl-eye" cx="45" cy="59" r="4.2"/><circle class="gx-hl-eye" cx="65" cy="57" r="4.2"/>' +
      '<ellipse cx="56" cy="76" rx="5" ry="6.6"/></g>' +
    '</g></svg>';

  function init(){
    var h1 = document.querySelector('.hwh-hero-h1');
    if(!h1 || h1.dataset.gxPlay) return;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if(mq && mq.matches) return;
    h1.dataset.gxPlay = '1';

    /* split each word into letters; the heading keeps its text for assistive tech */
    h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
    var letters = [];
    Array.prototype.forEach.call(h1.querySelectorAll('.hwh-w > span'), function(word){
      var text = word.textContent;
      word.textContent = '';
      word.setAttribute('aria-hidden', 'true');
      for(var i = 0; i < text.length; i++){
        var ch = text.charAt(i);
        var c = document.createElement('span'); c.className = 'gx-hl-c';
        var g = document.createElement('span'); g.className = 'gx-hl-g'; g.textContent = ch;
        c.appendChild(g); word.appendChild(c);
        var kind = ch === 'A' ? 'hex' : ch === 'o' ? 'round' : '';
        letters.push({ el: c, ch: ch, kind: kind, on: false, timer: 0, alt: null });
      }
    });
    var pool = letters.filter(function(l){ return l.kind; });

    function build(l){
      var a = document.createElement('span');
      a.className = 'gx-hl-a gx-hl-a--' + l.kind;
      a.innerHTML = l.kind === 'hex' ? HEX : ROUND;
      l.el.appendChild(a);
      l.alt = a;
      void a.offsetWidth;                            /* so the first swap transitions in */
    }
    function swap(l, ms){
      if(l.on) return;
      if(!l.alt) build(l);
      l.on = true;
      l.el.classList.add('is-alt');
      l.timer = setTimeout(function(){ l.on = false; l.el.classList.remove('is-alt'); }, ms);
    }

    var live = false, visible = true, loop = 0;
    function tick(){
      loop = setTimeout(tick, 1400 + Math.random() * 1400);
      if(!visible || document.hidden) return;
      var idle = pool.filter(function(l){ return !l.on; });
      if(!idle.length) return;
      /* usually one character at a time, now and then both together */
      var n = Math.random() < 0.3 ? 2 : 1;
      for(var k = 0; k < n && idle.length; k++){
        swap(idle.splice(Math.floor(Math.random() * idle.length), 1)[0], 2200 + Math.random() * 1400);
      }
    }
    function start(){
      if(live) return;
      live = true;
      /* both characters ride in with the words, then the loop takes over */
      pool.forEach(function(l, i){ swap(l, 2800 + i * 700); });
      /* once the words have landed, drop the word masks so legs can hang below the line */
      setTimeout(function(){ h1.classList.add('gx-hl-live'); }, 1500);
      loop = setTimeout(tick, 2400);
    }
    pool.forEach(function(l){
      l.el.addEventListener('mouseenter', function(){ if(live) swap(l, 1800); });
    });
    if('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ visible = es[0].isIntersecting; }, { threshold: 0.1 }).observe(h1);
    }
    if(mq && mq.addEventListener) mq.addEventListener('change', function(){
      if(mq.matches){ clearTimeout(loop); live = false; letters.forEach(function(l){ clearTimeout(l.timer); l.on = false; l.el.classList.remove('is-alt'); }); }
      else start();
    });
    start();
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
