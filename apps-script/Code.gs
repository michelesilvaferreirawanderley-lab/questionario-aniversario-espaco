/**
 * Questionário de Aniversário — Espaço Ponta Verde
 *
 * Recebimento das respostas da página pública (GitHub Pages).
 * - A foto vai para a pasta do Drive configurada nas Script Properties.
 * - Os dados vão para a planilha configurada nas Script Properties.
 * - Nenhum ID, telefone ou dado pessoal fica neste código.
 *
 * Configuração (uma única vez, no editor do Apps Script):
 *   1. Execute configureProject('ID_DA_PLANILHA', 'NOME_DA_ABA', 'ID_DA_PASTA')
 *      substituindo os valores apenas na hora de executar — não salve IDs
 *      reais em código que será publicado em repositório público.
 *      Ou preencha SPREADSHEET_ID, SHEET_NAME e DRIVE_FOLDER_ID em
 *      Configurações do projeto > Propriedades do script.
 *   2. Execute verifyConfiguration() para conferir.
 *   3. Implante como Web App: executar como a proprietária e acesso para
 *      qualquer pessoa. Copie a URL /exec para assets/js/config.js.
 */

var HEADERS = [
  'Data/hora',
  'Nome',
  'Dia',
  'Mês',
  'Ano',
  'Telefone',
  'Versículo preferido',
  'Ministério',
  'O que gosta de fazer',
  'Autorização',
  'Foto (link/arquivo)',
  'Observações'
];

var MINISTRIES = [
  'Facilitadores',
  'Tesoureiro',
  'Secretária',
  'Recepção',
  'Diaconato',
  'Mulher',
  'Criança',
  'Adolescente',
  'Família',
  'Classes Bíblicas',
  'Jovens',
  'Escola Sabatina',
  'Comunicação',
  'Mídia',
  'Dê as Mãos',
  'Patrimônio',
  'Mordomia',
  'Esporte e Lazer',
  'Saúde',
  'Louvor'
];

var AUTHORIZATION_YES = 'Sim, autorizo ser postado(a)';
var AUTHORIZATION_NO = 'Não, prefiro não ser postado(a)';

var MAX_BASE64_LENGTH = 4500000; // cerca de 3,3 MB de arquivo decodificado
var MAX_PHOTO_BYTES = 3500000;

/** Health check simples, sem nenhum dado. */
function doGet() {
  return jsonOutput_({
    ok: true,
    service: 'questionario-aniversario-espaco-ponta-verde',
    status: 'ok'
  });
}

/**
 * Recebe o JSON enviado pela página como text/plain
 * (assim o navegador não faz preflight CORS, que o Apps Script não responde).
 */
function doPost(e) {
  var payload;
  try {
    payload = parsePayload_(e);
  } catch (err) {
    return jsonOutput_({
      ok: false,
      code: 'invalid_request',
      message: 'Não conseguimos ler o envio. Tente novamente.'
    });
  }

  // Honeypot antispam: campo invisível que só robôs preenchem.
  // Responde como sucesso, sem gravar nada, para não dar pista ao robô.
  if (payload.website) {
    return jsonOutput_({ ok: true });
  }

  var validation = validatePayload_(payload);
  if (validation.error) {
    return jsonOutput_({ ok: false, code: 'validation', message: validation.error });
  }
  var data = validation.data;

  var lock = LockService.getScriptLock();
  var photoFile = null;
  try {
    lock.waitLock(30000);

    var config = getConfig_();
    var sheet = getSheet_(config);
    ensureHeaders_(sheet);

    if (isDuplicate_(sheet, data.name, data.phone)) {
      return jsonOutput_({
        ok: false,
        code: 'duplicate',
        message: 'Já recebemos um cadastro com esse nome e esse telefone. Se precisar corrigir alguma informação, fale com a organização.'
      });
    }

    photoFile = savePhoto_(config, data);

    var row = [
      new Date(),
      safeCellText_(data.name),
      data.day,
      data.month,
      data.year === null ? '' : data.year,
      safeCellText_(formatPhone_(data.phone)),
      safeCellText_(data.verse),
      safeCellText_(data.ministry),
      safeCellText_(data.likes),
      safeCellText_(data.authorization),
      photoFile.getUrl(),
      'GitHub Pages'
    ];

    try {
      sheet.appendRow(row);
    } catch (appendError) {
      // Não deixar foto órfã no Drive se a linha não for gravada.
      try { photoFile.setTrashed(true); } catch (ignored) {}
      photoFile = null;
      throw appendError;
    }

    return jsonOutput_({ ok: true });
  } catch (err) {
    console.error('Erro ao registrar resposta: ' + (err && err.message ? err.message : err));
    return jsonOutput_({
      ok: false,
      code: 'error',
      message: 'Não foi possível concluir o cadastro agora. Aguarde um instante e tente novamente.'
    });
  } finally {
    try { lock.releaseLock(); } catch (ignored) {}
  }
}

/**
 * Configura as Script Properties e confere planilha, aba e pasta.
 * Execute manualmente no editor, uma única vez. Não salve os IDs reais
 * neste arquivo se ele for para um repositório público.
 */
function configureProject(spreadsheetId, sheetName, driveFolderId) {
  if (!spreadsheetId || !driveFolderId) {
    throw new Error('Informe o ID da planilha e o ID da pasta do Drive ao executar configureProject.');
  }

  var spreadsheet = SpreadsheetApp.openById(String(spreadsheetId).trim());
  var sheet = sheetName
    ? spreadsheet.getSheetByName(String(sheetName).trim())
    : spreadsheet.getSheets()[0];
  if (!sheet) {
    throw new Error('A aba informada não foi encontrada na planilha.');
  }

  var folder = DriveApp.getFolderById(String(driveFolderId).trim());

  ensureHeaders_(sheet);

  PropertiesService.getScriptProperties().setProperties({
    SPREADSHEET_ID: String(spreadsheetId).trim(),
    SHEET_NAME: sheet.getName(),
    DRIVE_FOLDER_ID: String(driveFolderId).trim()
  });

  return {
    ok: true,
    spreadsheetName: spreadsheet.getName(),
    sheetName: sheet.getName(),
    folderName: folder.getName()
  };
}

/** Confere a configuração sem expor IDs. Execute manualmente no editor. */
function verifyConfiguration() {
  var properties = PropertiesService.getScriptProperties().getProperties();
  var result = {
    spreadsheetIdConfigured: Boolean(properties.SPREADSHEET_ID),
    sheetNameConfigured: Boolean(properties.SHEET_NAME),
    driveFolderIdConfigured: Boolean(properties.DRIVE_FOLDER_ID),
    spreadsheetName: null,
    sheetName: null,
    folderName: null,
    headersOk: false,
    responseRows: null
  };

  if (result.spreadsheetIdConfigured) {
    var spreadsheet = SpreadsheetApp.openById(properties.SPREADSHEET_ID);
    result.spreadsheetName = spreadsheet.getName();
    var sheet = properties.SHEET_NAME
      ? spreadsheet.getSheetByName(properties.SHEET_NAME)
      : spreadsheet.getSheets()[0];
    if (sheet) {
      result.sheetName = sheet.getName();
      result.headersOk = headersMatch_(sheet);
      result.responseRows = Math.max(0, sheet.getLastRow() - 1);
    }
  }

  if (result.driveFolderIdConfigured) {
    result.folderName = DriveApp.getFolderById(properties.DRIVE_FOLDER_ID).getName();
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Internos                                                            */
/* ------------------------------------------------------------------ */

function jsonOutput_(object) {
  return ContentService
    .createTextOutput(JSON.stringify(object))
    .setMimeType(ContentService.MimeType.JSON);
}

function parsePayload_(e) {
  if (!e || !e.postData || !e.postData.contents) {
    throw new Error('Corpo vazio.');
  }
  var payload = JSON.parse(e.postData.contents);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Payload inválido.');
  }
  return payload;
}

function cleanText_(value, maxLength) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function normalizePhone_(value) {
  var digits = String(value || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.indexOf('55') === 0) {
    digits = digits.slice(2);
  }
  return digits;
}

function formatPhone_(digits) {
  if (digits.length === 11) {
    return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 7) + '-' + digits.slice(7);
  }
  if (digits.length === 10) {
    return '(' + digits.slice(0, 2) + ') ' + digits.slice(2, 6) + '-' + digits.slice(6);
  }
  return digits;
}

function isLeapYear_(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth_(month, year) {
  var days = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month === 2 && year && !isLeapYear_(year)) return 28;
  return days[month - 1];
}

function validatePayload_(payload) {
  var name = cleanText_(payload.name, 120);
  if (name.length < 3) {
    return { error: 'Escreva o nome completo de quem faz aniversário.' };
  }

  var phone = normalizePhone_(payload.phone);
  if (phone.length !== 10 && phone.length !== 11) {
    return { error: 'Confira o telefone: informe o DDD e o número completo.' };
  }

  var day = Number(payload.day);
  var month = Number(payload.month);
  var year = (payload.year === null || payload.year === undefined || payload.year === '')
    ? null
    : Number(payload.year);
  var currentYear = new Date().getFullYear();

  if (!isFinite(day) || Math.floor(day) !== day || day < 1 || day > 31) {
    return { error: 'Informe o dia do aniversário, de 1 a 31.' };
  }
  if (!isFinite(month) || Math.floor(month) !== month || month < 1 || month > 12) {
    return { error: 'Selecione o mês do aniversário.' };
  }
  if (year !== null && (!isFinite(year) || Math.floor(year) !== year || year < 1900 || year > currentYear)) {
    return { error: 'Confira o ano do aniversário ou deixe esse campo vazio.' };
  }
  if (day > daysInMonth_(month, year)) {
    return { error: 'Essa data não existe nesse mês. Confira o dia e o mês.' };
  }

  var ministry = cleanText_(payload.ministry, 80);
  if (ministry && MINISTRIES.indexOf(ministry) === -1) {
    return { error: 'Selecione um ministério da lista ou deixe o campo vazio.' };
  }

  var authorization = cleanText_(payload.authorization, 80);
  if (authorization !== AUTHORIZATION_YES && authorization !== AUTHORIZATION_NO) {
    return { error: 'Escolha uma das duas opções de autorização.' };
  }

  var photo = payload.photo;
  if (!photo || typeof photo !== 'object' || typeof photo.base64 !== 'string' || !photo.base64) {
    return { error: 'Escolha a foto mais bonita para concluir o cadastro.' };
  }
  var base64 = photo.base64.replace(/^data:[^;]+;base64,/, '');
  if (base64.length > MAX_BASE64_LENGTH || !/^[A-Za-z0-9+/=\s]+$/.test(base64)) {
    return { error: 'Essa foto ficou grande demais. Escolha outra foto e tente novamente.' };
  }
  var mimeType = cleanText_(photo.mimeType, 60).toLowerCase();
  var extensions = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  };
  if (!extensions[mimeType]) {
    return { error: 'Formato de foto não aceito. Escolha uma foto em JPG ou PNG.' };
  }

  return {
    data: {
      name: name,
      phone: phone,
      day: day,
      month: month,
      year: year,
      verse: cleanText_(payload.verse, 300),
      ministry: ministry,
      likes: cleanText_(payload.likes, 300),
      authorization: authorization,
      photoBase64: base64,
      photoMimeType: mimeType,
      photoExtension: extensions[mimeType]
    }
  };
}

function getConfig_() {
  var properties = PropertiesService.getScriptProperties().getProperties();
  if (!properties.SPREADSHEET_ID || !properties.DRIVE_FOLDER_ID) {
    throw new Error('Script Properties não configuradas.');
  }
  return {
    spreadsheetId: properties.SPREADSHEET_ID,
    sheetName: properties.SHEET_NAME || '',
    driveFolderId: properties.DRIVE_FOLDER_ID
  };
}

function getSheet_(config) {
  var spreadsheet = SpreadsheetApp.openById(config.spreadsheetId);
  var sheet = config.sheetName
    ? spreadsheet.getSheetByName(config.sheetName)
    : spreadsheet.getSheets()[0];
  if (!sheet) {
    throw new Error('Aba de respostas não encontrada.');
  }
  return sheet;
}

function headersMatch_(sheet) {
  if (sheet.getLastRow() < 1) return false;
  var values = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  for (var i = 0; i < HEADERS.length; i++) {
    if (String(values[i] || '').trim() !== HEADERS[i]) return false;
  }
  return true;
}

function ensureHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
    return;
  }
  if (!headersMatch_(sheet)) {
    throw new Error('O cabeçalho da aba não corresponde às colunas esperadas.');
  }
}

function normalizeForCompare_(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Duplicidade apenas quando nome normalizado E telefone coincidem.
 * O mesmo telefone com nomes diferentes é aceito, para pai/mãe
 * registrar mais de uma criança com o próprio telefone.
 */
function isDuplicate_(sheet, name, phone) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;

  var values = sheet.getRange(2, 2, lastRow - 1, 5).getValues(); // B..F
  var targetName = normalizeForCompare_(name);

  for (var i = 0; i < values.length; i++) {
    var existingName = normalizeForCompare_(values[i][0]); // coluna B: Nome
    var existingPhone = normalizePhone_(values[i][4]);     // coluna F: Telefone
    if (existingName === targetName && existingPhone === phone) {
      return true;
    }
  }
  return false;
}

function savePhoto_(config, data) {
  var bytes = Utilities.base64Decode(data.photoBase64);
  if (!bytes || bytes.length === 0 || bytes.length > MAX_PHOTO_BYTES) {
    throw new Error('Foto inválida ou grande demais.');
  }

  var dayText = ('0' + data.day).slice(-2);
  var monthText = ('0' + data.month).slice(-2);
  var safeName = data.name
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  var fileName = safeName + ' - ' + dayText + '-' + monthText + '.' + data.photoExtension;

  var blob = Utilities.newBlob(bytes, data.photoMimeType, fileName);
  var folder = DriveApp.getFolderById(config.driveFolderId);
  var file = folder.createFile(blob);

  // Foto privada por padrão: nenhum compartilhamento é criado.
  // O link gravado na planilha só abre para quem já tem acesso à pasta/conta.
  try {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (ignored) {}

  return file;
}

/** Neutraliza injeção de fórmula em células de texto. */
function safeCellText_(value) {
  var text = String(value === null || value === undefined ? '' : value);
  if (/^[=+\-@\t\r]/.test(text)) {
    return "'" + text;
  }
  return text;
}
