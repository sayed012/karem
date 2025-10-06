// main.js — ملف جاهز للعمل: نجوم 3D، صوت خلفي، تفاعل ماوس، لغات، تنقل، حجز -> واتساب.
// (حاولت أعمله مرن: لو THREE مش محمَّل، هينزله تلقائياً)

(function () {
  // ------------ مساعدة لتحميل مكتبات إذا لزم ----------
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = () => resolve();
      s.onerror = (e) => reject(e);
      document.head.appendChild(s);
    });
  }

  // ------------ تأكد إن DOM جاهز ------------------------
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ready);
  } else {
    ready();
  }

  async function ready() {
    try {
      // لو THREE غير موجود نحمله
      if (typeof THREE === "undefined") {
        await loadScript("https://cdn.jsdelivr.net/npm/three@0.150.0/build/three.min.js");
        console.log("three.js تم تحميلها تلقائياً");
      }
      startApp();
    } catch (err) {
      console.error("فشل تحميل المكتبات:", err);
      alert("فشل تحميل مكتبات الواجهة. افتح Console وشوف الخطأ.");
    }
  }

  // ------------ التطبيق الرئيسي -----------------------
  function startApp() {
    // ---------- إعداد المشهد والrenderer ----------
    let scene, camera, renderer, starGeo, stars;
    let mouseX = 0, mouseY = 0, targetX = 0, targetY = 0;

    function createRenderer() {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.domElement.style.position = "fixed";
      renderer.domElement.style.top = "0";
      renderer.domElement.style.left = "0";
      renderer.domElement.style.zIndex = "-3"; // تحت الواجهة
      renderer.domElement.style.pointerEvents = "none";
      document.body.prepend(renderer.domElement);
    }

    function initStars() {
      scene = new THREE.Scene();

      camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 5000);
      camera.position.set(0, 0, 1.5);

      createRenderer();

      // نقاط نجوم (BufferGeometry) — عدد يتكيف مع حجم الشاشة
      const base = Math.round((window.innerWidth * window.innerHeight) / 50000); // scale with screen
      const starCount = Math.min(6000, Math.max(800, 1200 * (base || 1)));

      starGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(starCount * 3);
      const speeds = new Float32Array(starCount); // each star speed (for variance)

      for (let i = 0; i < starCount; i++) {
        const i3 = i * 3;
        positions[i3 + 0] = (Math.random() - 0.5) * 3000; // x
        positions[i3 + 1] = (Math.random() - 0.5) * 1600; // y
        positions[i3 + 2] = (Math.random() - 0.5) * 3000; // z
        speeds[i] = 0.2 + Math.random() * 1.2;
      }

      starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      starGeo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));

      // sprite for points
      let sprite = null;
      try {
        sprite = new THREE.TextureLoader().load("https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/sprites/disc.png");
      } catch (e) {
        sprite = null;
      }

      const starMat = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 2.2,
        map: sprite,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false
      });

      stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      // subtle ambient light (small effect on scene if later objects exist)
      const amb = new THREE.AmbientLight(0xffffff, 0.0);
      scene.add(amb);

      // start loop
      animate();
    }

    // ---------- أنيميشن ----------
    let lastTime = performance.now();
    function animate() {
      const now = performance.now();
      const dt = (now - lastTime) * 0.001; // seconds
      lastTime = now;

      // smooth mouse lerp
      targetX += (mouseX - targetX) * 0.05;
      targetY += (mouseY - targetY) * 0.05;

      // rotate camera gently based on target
      camera.rotation.x = Math.PI / 2 + targetY * 0.08;
      camera.rotation.z = targetX * 0.08;

      // move stars (along z) to create depth feeling
      const posAttr = starGeo.getAttribute("position");
      const speeds = starGeo.getAttribute("aSpeed");
      for (let i = 0, l = posAttr.count; i < l; i++) {
        // move each star towards negative z (towards camera direction)
        let z = posAttr.getZ(i);
        z += speeds.getX ? speeds.getX(i) * dt * 80 : (speeds.array ? speeds.array[i] : 0.5) * dt * 80;
        // wrap-around
        if (z > 1600) z = -1600;
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;

      // subtle rotation for depth
      stars.rotation.y += 0.0006;
      stars.rotation.x += 0.0001;

      renderer.render(scene, camera);
      requestAnimationFrame(animate);
    }

    // ---------- تعامل مع الماوس / اللمس ----------
    function setupPointer() {
      function onMove(clientX, clientY) {
        mouseX = (clientX / window.innerWidth - 0.5) * 2;
        mouseY = (clientY / window.innerHeight - 0.5) * -2;
      }
      window.addEventListener("mousemove", (e) => onMove(e.clientX, e.clientY), { passive: true });
      window.addEventListener("touchmove", (e) => {
        if (e.touches && e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
    }

    // ---------- إعادة الحجم ----------
    window.addEventListener("resize", () => {
      if (!camera || !renderer) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // ---------- الصوت الخلفي (مع تحكم) ----------
    let audio, audioLoaded = false;
    function setupAudio() {
      try {
        const listener = new THREE.AudioListener();
        camera.add(listener);
        audio = new THREE.Audio(listener);
        const loader = new THREE.AudioLoader();
        // ملف صوتي هادئ — لو تحب تغيّره ضع رابط جديد
        loader.load(
          "https://cdn.pixabay.com/audio/2021/10/26/audio_18d6d053e7.mp3",
          (buffer) => {
            audio.setBuffer(buffer);
            audio.setLoop(true);
            audio.setVolume(0.14);
            audioLoaded = true;
            // حاول التشغيل (قد يمنع المتصفح — إذا منع سيظهر زر)
            tryPlayAudio();
          },
          undefined,
          (err) => {
            console.warn("Audio load failed:", err);
            audioLoaded = false;
          }
        );
      } catch (e) {
        console.warn("Audio init error:", e);
      }

      // أضف زر تحكم مرئي بسيط لو مش موجود
      let ctrl = document.getElementById("audioToggle");
      if (!ctrl) {
        ctrl = document.createElement("button");
        ctrl.id = "audioToggle";
        ctrl.innerText = "🔊";
        Object.assign(ctrl.style, {
          position: "fixed",
          left: "12px",
          bottom: "12px",
          zIndex: 9999,
          padding: "8px 10px",
          borderRadius: "8px",
          border: "none",
          background: "linear-gradient(90deg,#00ccff,#6b5bff)",
          color: "#001",
          cursor: "pointer",
          boxShadow: "0 10px 30px rgba(0,0,0,0.5)"
        });
        document.body.appendChild(ctrl);
      }
      ctrl.addEventListener("click", () => {
        if (!audioLoaded) return;
        if (!audio.isPlaying) {
          audio.play();
          ctrl.innerText = "🔈"; // playing
        } else {
          audio.pause();
          ctrl.innerText = "🔊";
        }
      });
    }

    // محاولة تشغيل الصوت (بعض المتصفحات تمنع autoplay => نحتاج تفاعل)
    function tryPlayAudio() {
      if (!audio || !audioLoaded) return;
      audio.play().then(() => {
        const ctrl = document.getElementById("audioToggle");
        if (ctrl) ctrl.innerText = "🔈";
      }).catch((err) => {
        // autoplay blocked — سيظهر زر التشغيل للمستخدم
        const ctrl = document.getElementById("audioToggle");
        if (ctrl) ctrl.innerText = "🔊";
        console.info("Autoplay blocked — user interaction required to start audio.");
      });
    }

    // ---------- واجهة المستخدم: التنقل و اللغة و الحجز ----------
    function setupUI() {
      // smooth scroll for next-section and bookNow and continue
      const nextBtns = document.querySelectorAll(".next-section, .bookNow, #continueBtn");
      nextBtns.forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          const targetId = btn.getAttribute("data-target");
          if (targetId) {
            const el = document.getElementById(targetId);
            if (el) el.scrollIntoView({ behavior: "smooth" });
          } else {
            const el = document.getElementById("gallery");
            if (el) el.scrollIntoView({ behavior: "smooth" });
          }
          // user interacted => try to start audio if available
          tryPlayAudio();
        });
      });

      // language toggle
      const langBtn = document.getElementById("langToggle");
      let currentLang = "en";
      if (langBtn) {
        langBtn.addEventListener("click", () => {
          currentLang = currentLang === "en" ? "ar" : "en";
          applyLang(currentLang);
        });
      }

      function applyLang(lang) {
        const texts = {
          en: {
            welcome: "Welcome to<br/>Kareem Alaa Photography",
            sub: "Capturing timeless moments from another dimension ✨",
            gallery: "Gallery", packages: "Packages", booking: "Book a Session",
            contact: "Contact Me", continue: "Continue",
            bookNow: "Book Now", send: "Send Booking",
            backTop: "⬆ Back to Top"
          },
          ar: {
            welcome: "أهلاً بيك في<br/>كريم علاء فوتوغرافي",
            sub: "نلتقط لحظات خالدة من بعد آخر ✨",
            gallery: "المعرض", packages: "البكجات", booking: "احجز جلسة تصوير",
            contact: "تواصل معي", continue: "استمرار",
            bookNow: "احجز", send: "إرسال الحجز",
            backTop: "⬆ أعلى"
          }
        };
        const t = texts[lang] || texts.en;
        const wEl = document.getElementById("welcomeText");
        if (wEl) wEl.innerHTML = t.welcome;
        const sub = document.getElementById("subText");
        if (sub) sub.textContent = t.sub;
        const galleryTitle = document.getElementById("galleryTitle");
        if (galleryTitle) galleryTitle.textContent = t.gallery;
        const packagesTitle = document.getElementById("packagesTitle");
        if (packagesTitle) packagesTitle.textContent = t.packages;
        const bookingTitle = document.getElementById("bookingTitle");
        if (bookingTitle) bookingTitle.textContent = t.booking;
        const contactTitle = document.getElementById("contactTitle");
        if (contactTitle) contactTitle.textContent = t.contact;
        const contBtn = document.getElementById("continueBtn");
        if (contBtn) contBtn.textContent = t.continue;
        // booking form button text
        const sendBtn = document.getElementById("sendBtn");
        if (sendBtn) sendBtn.textContent = t.send;
        // direction
        document.documentElement.dir = (lang === "ar") ? "rtl" : "ltr";
      }

      // initial
      applyLang("en");

      // booking form -> whatsapp
      const bookingForm = document.getElementById("bookingForm");
      if (bookingForm) {
        bookingForm.addEventListener("submit", (e) => {
          e.preventDefault();
          const name = (document.getElementById("name") || {}).value || "";
          const date = (document.getElementById("date") || {}).value || "";
          const session = (document.getElementById("session") || {}).value || "";
          if (!name || !date || !session) {
            alert((document.documentElement.dir === "rtl") ? "من فضلك املأ كل الحقول" : "Please fill all fields");
            return;
          }
          const msgEn = `Hello, I'm ${name}. I'd like to book a ${session} session on ${date}.`;
          const msgAr = `مرحباً، أنا ${name}. أود حجز جلسة ${session} بتاريخ ${date}.`;
          const text = (document.documentElement.dir === "rtl") ? msgAr : msgEn;
          // رقم واتساب — غيره هنا لو محتاج
          const phone = "201023239168";
          const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
          window.open(url, "_blank");
        });
      }

      // Back to top button (if present)
      const backBtn = document.getElementById("backBtn");
      if (backBtn) backBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

      // small visual polish: reveal sections on scroll
      const sections = document.querySelectorAll(".section");
      const io = new IntersectionObserver((entries) => {
        entries.forEach(en => {
          if (en.isIntersecting) en.target.classList.add("in-view");
        });
      }, { threshold: 0.15 });
      sections.forEach(s => io.observe(s));
    }

    // ---------- تهيئة كاملة ----------
    initStars();
    setupPointer();
    setupAudio();
    setupUI();
  } // end startApp
})(); // end IIFE

// ========== Lightbox Popup للصور ==========
const galleryImages = document.querySelectorAll(".photo-card img");
const lightbox = document.createElement("div");
lightbox.classList.add("lightbox");
const lightboxImg = document.createElement("img");
lightbox.appendChild(lightboxImg);
document.body.appendChild(lightbox);

galleryImages.forEach(img => {
  img.addEventListener("click", () => {
    lightboxImg.src = img.src;
    lightbox.classList.add("active");
  });
});

lightbox.addEventListener("click", () => {
  lightbox.classList.remove("active");
});

// ========== Albums & Photos Logic ==========
const albums = {
  portraits: [
    "https://images.unsplash.com/photo-1504208434309-cb69f4fe52b0",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba",
    "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e"
  ],
  fashion: [
    "https://images.unsplash.com/photo-1511765224389-37f0e77cf0eb",
    "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f",
    "https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e"
  ],
  events: [
    "https://images.unsplash.com/photo-1508672019048-805c876b67e2",
    "https://images.unsplash.com/photo-1504208434309-cb69f4fe52b0",
    "https://images.unsplash.com/photo-1519681393784-d120267933ba"
  ]
};

const albumsView = document.getElementById("albumsView");
const photosView = document.getElementById("photosView");
const photoGrid = document.getElementById("photoGrid");
const backToAlbums = document.getElementById("backToAlbums");

document.querySelectorAll(".album-card").forEach(card => {
  card.addEventListener("click", () => {
    const albumName = card.getAttribute("data-album");
    loadAlbum(albumName);
  });
});

backToAlbums.addEventListener("click", () => {
  photosView.classList.add("hidden");
  albumsView.style.display = "grid";
});

function loadAlbum(name) {
  const photos = albums[name];
  photoGrid.innerHTML = "";
  photos.forEach(src => {
    const img = document.createElement("img");
    img.src = src;
    img.addEventListener("click", () => openLightbox(photos, src));
    photoGrid.appendChild(img);
  });
  albumsView.style.display = "none";
  photosView.classList.remove("hidden");
}

lightbox.classList.add("lightbox");
const prevBtn = document.createElement("span");
prevBtn.textContent = "⟨";
prevBtn.classList.add("nav-btn", "prev-btn");
const nextBtn = document.createElement("span");
nextBtn.textContent = "⟩";
nextBtn.classList.add("nav-btn", "next-btn");

lightbox.appendChild(prevBtn);
lightbox.appendChild(nextBtn);
lightbox.appendChild(lightboxImg);
document.body.appendChild(lightbox);

let currentAlbum = [];
let currentIndex = 0;

function openLightbox(album, src) {
  currentAlbum = album;
  currentIndex = album.indexOf(src);
  lightboxImg.src = src;
  lightbox.classList.add("active");
}

function showNext() {
  currentIndex = (currentIndex + 1) % currentAlbum.length;
  lightboxImg.src = currentAlbum[currentIndex];
}

function showPrev() {
  currentIndex = (currentIndex - 1 + currentAlbum.length) % currentAlbum.length;
  lightboxImg.src = currentAlbum[currentIndex];
}

nextBtn.addEventListener("click", showNext);
prevBtn.addEventListener("click", showPrev);
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) lightbox.classList.remove("active");
});