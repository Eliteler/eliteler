/* Eliteler vCard SaaS
 |--------------------------------------------------------------------------
 | Designed by NativeCode - https://nativecode.in
 | All rights reserved
 |--------------------------------------------------------------------------
*/

var scroll = new SmoothScroll('a[href*="#"]');
function closeCookie() {
    $(".cookie-consent").fadeOut(300);
}
// Card download buttons (save contact + QR image): a soft repeating glow while idle, and a clear flash on the button when it is pressed
(function () {
    "use strict";
    var STYLE_ID = "qr-download-flash-style";

    function addStyle() {
        if (document.getElementById(STYLE_ID)) { return; }
        var style = document.createElement("style");
        style.id = STYLE_ID;
        style.textContent =
            "@keyframes qrDownloadPulse{" +
            "0%,55%,100%{filter:brightness(1);box-shadow:0 0 0 0 transparent;}" +
            "70%{filter:brightness(1.3);box-shadow:0 0 0 5px rgba(255,255,255,.6),0 0 0 7px rgba(0,0,0,.12),0 0 14px 5px rgba(255,255,255,.45);}" +
            "85%{filter:brightness(1.1);box-shadow:0 0 0 10px rgba(255,255,255,0),0 0 0 12px rgba(0,0,0,0),0 0 18px 8px rgba(255,255,255,0);}}" +
            ".qr-download-pulse{animation:qrDownloadPulse 2.4s ease-in-out infinite;}" +
            "@keyframes qrDownloadPop{0%{transform:scale(1);}35%{transform:scale(1.22);}100%{transform:scale(1);}}" +
            ".qr-download-pop{animation:qrDownloadPop .45s ease-out 1 !important;}" +
            "@keyframes qrDownloadBurst{" +
            "0%{opacity:1;transform:scale(1);box-shadow:0 0 0 0 rgba(255,255,255,.95),0 0 0 2px rgba(0,0,0,.35),0 0 24px 10px rgba(255,255,255,.9);}" +
            "45%{opacity:.85;transform:scale(var(--qb-mid,1.9));box-shadow:0 0 0 10px rgba(255,255,255,.55),0 0 0 12px rgba(0,0,0,.18),0 0 46px 22px rgba(255,255,255,.75);}" +
            "100%{opacity:0;transform:scale(var(--qb-end,3));box-shadow:0 0 0 22px rgba(255,255,255,0),0 0 0 24px rgba(0,0,0,0),0 0 60px 30px rgba(255,255,255,0);}}" +
            ".qr-download-burst{position:fixed;background:#fff;pointer-events:none;z-index:2147483647;animation:qrDownloadBurst .7s ease-out 1 forwards;}" +
            "@media (prefers-reduced-motion: reduce){.qr-download-pulse{animation:none;}}";
        document.head.appendChild(style);
    }

    // Bright burst that starts on the button and spreads out, plus a quick "pop" of the button itself
    function flash(button) {
        if (!button || !button.getBoundingClientRect) { return; }
        addStyle();
        var rect = button.getBoundingClientRect();
        var burst = document.createElement("div");
        burst.className = "qr-download-burst";
        burst.style.left = rect.left + "px";
        burst.style.top = rect.top + "px";
        burst.style.width = rect.width + "px";
        burst.style.height = rect.height + "px";
        burst.style.borderRadius = window.getComputedStyle(button).borderRadius || "9999px";
        // wide buttons (not round icons) get a smaller spread so the flash stays on the button
        if (Math.max(rect.width, rect.height) > 96) { burst.style.setProperty("--qb-mid", "1.1"); burst.style.setProperty("--qb-end", "1.25"); }
        document.body.appendChild(burst);
        setTimeout(function () { if (burst.parentNode) { burst.parentNode.removeChild(burst); } }, 750);

        button.classList.add("qr-download-pop");
        setTimeout(function () { button.classList.remove("qr-download-pop"); }, 480);
    }
    window.qrDownloadFlash = flash;

    function setup() {
        var buttons = document.querySelectorAll('a[href*="/download/"], [onclick*="downloadQr"]');
        if (!buttons.length) { return; }
        addStyle();
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].classList.add("qr-download-pulse");
            buttons[i].addEventListener("click", function () { flash(this); });
        }
    }
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", setup); } else { setup(); }
})();
function downloadQr(url, size, name) {
    "use strict";
    
    var qrious = new QRious({ value: url, size: size });
    var qrDataURL = qrious.toDataURL();
    
    // Create a temporary canvas for composition
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d");
    var padding = name ? 50 : 0; // Space for text at the top
    
    canvas.width = size;
    canvas.height = size + padding;
    
    // Background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Draw Text
    if (name) {
        ctx.fillStyle = "#000000";
        ctx.font = "bold 20px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(name, canvas.width / 2, padding / 2);
    }
    
    // Draw QR Code
    var img = new Image();
    img.onload = function() {
        ctx.drawImage(img, 0, padding);
        var combinedDataURL = canvas.toDataURL("image/png");
        
        // Trigger the server-side download
        var form = document.createElement("form");
        form.method = "POST";
        form.action = "/download-qr-image";
        form.style.display = "none";
        
        var csrf = document.querySelector('meta[name="csrf-token"]');
        if (csrf) {
            var csrfInput = document.createElement("input");
            csrfInput.type = "hidden";
            csrfInput.name = "_token";
            csrfInput.value = csrf.content;
            form.appendChild(csrfInput);
        }
        
        var dataInput = document.createElement("input");
        dataInput.type = "hidden";
        dataInput.name = "image_data";
        dataInput.value = combinedDataURL;
        form.appendChild(dataInput);
        
        var fileInput = document.createElement("input");
        fileInput.type = "hidden";
        fileInput.name = "filename";
        fileInput.value = "ecard-qr.png";
        form.appendChild(fileInput);
        
        document.body.appendChild(form);
        form.submit();
        document.body.removeChild(form);
    };
    img.src = qrDataURL;
}
function updateQr(e) {
    "use strict";
    var t = new QRious({ value: e, size: 200 });
    ($(".qr-code").html(t.image), $("#download").show());
}

(!(function (e) {
    "use strict";
    var t = document.querySelectorAll(".send-modal-open");
    if (t)
        for (var o = 0; o < t.length; o++)
            t[o].addEventListener("click", function (e) {
                (e.preventDefault(), c());
            });
    let n = document.querySelector(".send-modal-overlay");
    n && n.addEventListener("click", c);
    var l = document.querySelectorAll(".modal-close");
    if (l) for (var o = 0; o < l.length; o++) l[o].addEventListener("click", c);
    function c() {
        let e = document.querySelector("body"),
            t = document.querySelector(".send-modal");
        t &&
            (t.classList.toggle("opacity-0"),
            t.classList.toggle("pointer-events-none"),
            e.classList.toggle("modal-active"));
    }
    document.onkeydown = function (e) {
        e = e || window.event;
        var t = !1;
        (t =
            "key" in e
                ? "Escape" === e.key || "Esc" === e.key
                : 27 === e.keyCode) &&
            document.body.classList.contains("modal-active") &&
            c();
    };
})(jQuery),
    (function (e) {
        "use strict";
        e(document).ready(function () {
            for (
                var e = document.querySelectorAll(".qr-modal-open"), t = 0;
                t < e.length;
                t++
            )
                e[t].addEventListener("click", function (e) {
                    (e.preventDefault(), l());
                });
            let o = document.querySelector(".qr-modal-overlay");
            o && o.addEventListener("click", l);
            for (
                var n = document.querySelectorAll(".modal-close"), t = 0;
                t < n.length;
                t++
            )
                n[t].addEventListener("click", l);
            function l() {
                let e = document.querySelector("body"),
                    t = document.querySelector(".qr-modal");
                t &&
                    (t.classList.toggle("opacity-0"),
                    t.classList.toggle("pointer-events-none"),
                    e.classList.toggle("modal-active"));
            }
            document.onkeydown = function (e) {
                e = e || window.event;
                var t = !1;
                (t =
                    "key" in e
                        ? "Escape" === e.key || "Esc" === e.key
                        : 27 === e.keyCode) &&
                    document.body.classList.contains("modal-active") &&
                    l();
            };
        });
    })(jQuery));
// Info pop modal
$("#closeInfoPopModal").click(function () {
    "use strict";
    $("#infoPopModal").hide();
});
// Newsletter Modal
setTimeout(function () {
    $("#newsletterModal").removeClass("hidden");
}, 5e3);
const csrfToken = $("#newsletterModal").data("csrf"),
    emailError = $("#newsletterModal").data("email-error"),
    vaildEmailError = $("#newsletterModal").data("vaild-email-error");
$("#newsletterModal").on("click", "#subscribeButton", function (e) {
    e.preventDefault();
    let r = $("#newsletter_email").val(),
        s = $("#card_id").val();
    if (!r) {
        ($("#errorMessage").text(emailError).removeClass("hidden").fadeIn(),
            setTimeout(() => {
                $("#errorMessage").fadeOut();
            }, 1500));
        return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r)) {
        ($("#errorMessage")
            .text(vaildEmailError)
            .removeClass("hidden")
            .fadeIn(),
            setTimeout(() => {
                $("#errorMessage").fadeOut();
            }, 1500));
        return;
    }
    ($("#subscribeButton").prop("disabled", !0),
        $("#subscribeButton").text("Loading..."),
        $.ajax({
            url: "/subscribe/newsletter",
            type: "POST",
            data: { email: r, card_id: s, _token: csrfToken },
            success: function (e) {
                if ("failed" == e.status) {
                    ($("#errorNewsMessage")
                        .text(e.message)
                        .removeClass("hidden")
                        .fadeIn(),
                        setTimeout(() => {
                            $("#errorNewsMessage").fadeOut();
                        }, 3e3),
                        $("#subscribeButton").prop("disabled", !1),
                        $("#subscribeButton").text("Subscribe"));
                    return;
                }
                ($("#successNewsMessage")
                    .text(e.message)
                    .removeClass("hidden")
                    .fadeIn(),
                    setTimeout(() => {
                        $("#successNewsMessage").fadeOut();
                    }, 3e3),
                    $("#newsletter_email").val(""),
                    $("#card_id").val(""),
                    $("#subscribeButton").prop("disabled", !1),
                    $("#subscribeButton").text("Subscribe"));
            },
            error: function (e) {
                (console.error(e.responseText),
                    $("#errorNewsMessage")
                        .text(emailError)
                        .removeClass("hidden")
                        .fadeIn(),
                    setTimeout(() => {
                        $("#errorNewsMessage").fadeOut();
                    }, 3e3),
                    $("#subscribeButton").prop("disabled", !1),
                    $("#subscribeButton").text("Subscribe"));
            },
        }));
});
