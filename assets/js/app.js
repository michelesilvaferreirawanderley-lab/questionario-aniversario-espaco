(function () {
  "use strict";

  var MAX_PHOTO_DIMENSION = 1200;
  var MAX_PHOTO_BYTES = 900 * 1024;

  var form = document.getElementById("birthday-form");
  var configWarning = document.getElementById("config-warning");
  var formStatus = document.getElementById("form-status");
  var submitButton = document.getElementById("submit-button");
  var successPanel = document.getElementById("success-panel");
  var anotherButton = document.getElementById("another-button");

  var photoInput = document.getElementById("photo");
  var photoPreview = document.getElementById("photo-preview");
  var photoPlaceholder = document.getElementById("photo-placeholder");
  var photoStatus = document.getElementById("photo-status");

  var preparedPhoto = null; // { base64, mimeType, fileName }
  var previewUrl = null;
  var sending = false;

  function endpoint() {
    var config = window.APP_CONFIG || {};
    return typeof config.endpoint === "string" ? config.endpoint.trim() : "";
  }

  function endpointConfigured() {
    var url = endpoint();
    return /^https:\/\/script\.google\.com\//.test(url) &&
      url.indexOf("/exec") !== -1 &&
      url.indexOf("COLE_AQUI") === -1;
  }

  function showConfigWarning() {
    configWarning.hidden = endpointConfigured();
  }

  function showFormError(message) {
    formStatus.textContent = message;
    formStatus.hidden = false;
    formStatus.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function clearFormError() {
    formStatus.textContent = "";
    formStatus.hidden = true;
  }

  function setPhotoStatus(message, kind) {
    photoStatus.textContent = message;
    photoStatus.classList.remove("is-error", "is-ok");
    if (kind) photoStatus.classList.add(kind);
  }

  function digitsOnly(value) {
    return String(value || "").replace(/\D/g, "");
  }

  function normalizePhone(value) {
    var digits = digitsOnly(value);
    if ((digits.length === 12 || digits.length === 13) && digits.indexOf("55") === 0) {
      digits = digits.slice(2);
    }
    return digits;
  }

  function isLeapYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  function daysInMonth(month, year) {
    var days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (month === 2 && year && !isLeapYear(year)) return 28;
    return days[month - 1];
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || "");
        var comma = result.indexOf(",");
        resolve(comma >= 0 ? result.slice(comma + 1) : result);
      };
      reader.onerror = function () { reject(new Error("read")); };
      reader.readAsDataURL(blob);
    });
  }

  function loadImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).then(function (bitmap) {
        return {
          width: bitmap.width,
          height: bitmap.height,
          draw: function (ctx, width, height) {
            ctx.drawImage(bitmap, 0, 0, width, height);
          },
          close: function () { if (bitmap.close) bitmap.close(); }
        };
      });
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({
          width: img.naturalWidth,
          height: img.naturalHeight,
          draw: function (ctx, width, height) {
            ctx.drawImage(img, 0, 0, width, height);
          },
          close: function () { URL.revokeObjectURL(url); }
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("decode"));
      };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, quality) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("encode"));
      }, "image/jpeg", quality);
    });
  }

  function preparePhoto(file) {
    return loadImage(file).then(function (image) {
      var scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(image.width, image.height));
      var width = Math.max(1, Math.round(image.width * scale));
      var height = Math.max(1, Math.round(image.height * scale));
      var canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      image.draw(ctx, width, height);
      image.close();

      var quality = 0.84;
      function attempt() {
        return canvasToBlob(canvas, quality).then(function (blob) {
          if (blob.size > MAX_PHOTO_BYTES && quality > 0.5) {
            quality -= 0.12;
            return attempt();
          }
          return blob;
        });
      }
      return attempt();
    }).then(function (blob) {
      return blobToBase64(blob).then(function (base64) {
        return {
          blob: blob,
          base64: base64,
          mimeType: "image/jpeg",
          fileName: "foto.jpg"
        };
      });
    });
  }

  photoInput.addEventListener("change", function () {
    clearFormError();
    preparedPhoto = null;
    var file = photoInput.files && photoInput.files[0];
    if (!file) {
      photoPreview.hidden = true;
      photoPlaceholder.hidden = false;
      setPhotoStatus("A foto é reduzida no seu celular antes do envio, para não pesar.");
      return;
    }
    if (file.type && file.type.indexOf("image/") !== 0) {
      photoInput.value = "";
      setPhotoStatus("Esse arquivo não é uma foto. Escolha uma imagem da galeria.", "is-error");
      return;
    }

    setPhotoStatus("Preparando a sua foto…");
    preparePhoto(file).then(function (prepared) {
      preparedPhoto = prepared;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(prepared.blob);
      photoPreview.src = previewUrl;
      photoPreview.hidden = false;
      photoPlaceholder.hidden = true;
      setPhotoStatus("Foto pronta. Se quiser, toque em “Escolher foto” para trocar.", "is-ok");
    }).catch(function () {
      photoInput.value = "";
      photoPreview.hidden = true;
      photoPlaceholder.hidden = false;
      setPhotoStatus(
        "Não conseguimos abrir essa foto neste aparelho. Tente outra foto, de preferência em JPG ou PNG — se ela estiver em HEIC, faça uma captura de tela e escolha a captura.",
        "is-error"
      );
    });
  });

  function fieldValue(id) {
    return document.getElementById(id).value.trim();
  }

  function validateAndBuildPayload() {
    var name = fieldValue("name").replace(/\s+/g, " ");
    if (name.length < 3) {
      return { error: "Escreva o nome completo de quem faz aniversário." };
    }

    var phone = normalizePhone(fieldValue("phone"));
    if (phone.length !== 10 && phone.length !== 11) {
      return { error: "Confira o telefone: informe o DDD e o número completo." };
    }

    var day = Number(fieldValue("day"));
    var month = Number(fieldValue("month"));
    var yearText = fieldValue("year");
    var year = yearText ? Number(yearText) : null;
    var currentYear = new Date().getFullYear();

    if (!Number.isInteger(day) || day < 1 || day > 31) {
      return { error: "Informe o dia do aniversário, de 1 a 31." };
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return { error: "Selecione o mês do aniversário." };
    }
    if (year !== null && (!Number.isInteger(year) || year < 1900 || year > currentYear)) {
      return { error: "Confira o ano do aniversário ou deixe esse campo vazio." };
    }
    if (day > daysInMonth(month, year)) {
      return { error: "Essa data não existe nesse mês. Confira o dia e o mês." };
    }

    if (!preparedPhoto) {
      return { error: "Escolha a foto mais bonita para concluir o cadastro." };
    }

    var authorizationInput = form.querySelector('input[name="authorization"]:checked');
    if (!authorizationInput) {
      return { error: "Escolha uma das duas opções de autorização." };
    }

    return {
      payload: {
        name: name,
        day: day,
        month: month,
        year: year,
        phone: phone,
        verse: fieldValue("verse"),
        ministry: fieldValue("ministry"),
        likes: fieldValue("likes"),
        authorization: authorizationInput.value,
        photo: {
          base64: preparedPhoto.base64,
          mimeType: preparedPhoto.mimeType,
          fileName: preparedPhoto.fileName
        },
        website: document.getElementById("website").value
      }
    };
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (sending) return;
    clearFormError();
    showConfigWarning();

    if (!endpointConfigured()) {
      showFormError("O envio ainda está sendo configurado. Volte em instantes para concluir o cadastro.");
      return;
    }

    var result = validateAndBuildPayload();
    if (result.error) {
      showFormError(result.error);
      return;
    }

    sending = true;
    submitButton.disabled = true;
    submitButton.textContent = "Enviando…";

    // text/plain evita o preflight CORS que o Apps Script não responde.
    fetch(endpoint(), {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(result.payload),
      redirect: "follow"
    }).then(function (response) {
      return response.text().then(function (text) {
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        if (response.ok && data && data.ok === true) return data;
        var message = data && data.message
          ? data.message
          : "Não conseguimos confirmar o envio agora. Aguarde um instante e tente novamente.";
        throw new Error(message);
      });
    }).then(function () {
      form.hidden = true;
      successPanel.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }).catch(function (error) {
      showFormError(error && error.message
        ? error.message
        : "Não foi possível enviar agora. Confira a internet e tente novamente.");
    }).finally(function () {
      sending = false;
      submitButton.disabled = false;
      submitButton.textContent = "Enviar meu cadastro";
    });
  });

  anotherButton.addEventListener("click", function () {
    var phone = document.getElementById("phone").value;
    form.reset();
    document.getElementById("phone").value = phone;
    preparedPhoto = null;
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    photoPreview.removeAttribute("src");
    photoPreview.hidden = true;
    photoPlaceholder.hidden = false;
    setPhotoStatus("A foto é reduzida no seu celular antes do envio, para não pesar.");
    clearFormError();
    successPanel.hidden = true;
    form.hidden = false;
    document.getElementById("name").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  showConfigWarning();
})();
