window.DIZX_VERSION = 'v6.0.0-quantum';
window.DIZX_PROTOCOL = 'active';
console.log('%c DIZX AI v6 %c Storage Module %c Active %c by dizofficial',
  'background:#0f0f19;color:#00d2ff;padding:8px 12px;border-radius:6px 0 0 6px;font-weight:bold',
  'background:#a29bfe;color:#000;padding:8px 12px',
  'background:#00d2ff;color:#0f0f19;padding:8px 12px',
  'color:#aaa;margin-left:8px');

var Storage = (function() {
  var STORAGE_KEY_UPLOADS = 'uploads';
  var STORAGE_KEY_GROUPS = 'groups';
  var STORAGE_KEY_SETTINGS = 'settings';
  var STORAGE_KEY_BACKUP = 'backup';
  var DEFAULT_GROUPS = ['Narex', 'Azeline', 'TemanVirtual', 'VirtuaSpace'];
  var MAX_STORAGE_SIZE = 10 * 1024 * 1024;
  var MAX_FILE_SIZE = 50 * 1024 * 1024;
  var ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/svg+xml'];
  var ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/avi', 'video/mov', 'video/mkv'];
  var storageCallbacks = [];

  function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); }
    catch (e) { return null; }
  }

  function getUploads() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY_UPLOADS) || '[]'); }
    catch (e) { console.error('Storage: Gagal membaca uploads', e); return []; }
  }

  function saveUploads(uploads) {
    try {
      var data = JSON.stringify(uploads);
      if (data.length > MAX_STORAGE_SIZE) {
        var reduced = uploads.slice(-Math.floor(uploads.length * 0.7));
        data = JSON.stringify(reduced);
      }
      localStorage.setItem(STORAGE_KEY_UPLOADS, data);
      notifyCallbacks('uploadsUpdated', uploads);
      return true;
    } catch (e) {
      console.error('Storage: Gagal menyimpan uploads, storage penuh', e);
      return false;
    }
  }

  function addUpload(fileName, fileType, fileData, uploader, phone, desc, group) {
    if (!fileName || !fileData || !uploader) {
      return { success: false, message: 'Data upload tidak lengkap.' };
    }
    var type = 'photo';
    if (fileType && fileType.indexOf('video') !== -1) type = 'video';
    else if (fileType && fileType.indexOf('image') !== -1) type = 'photo';
    else type = 'file';

    var upload = {
      id: generateId(),
      fileName: fileName,
      type: type,
      mimeType: fileType || 'unknown',
      data: fileData,
      uploader: uploader,
      phone: phone || '',
      desc: desc || '',
      group: group || '',
      timestamp: new Date().toISOString(),
      size: fileData ? fileData.length : 0
    };

    var uploads = getUploads();
    uploads.push(upload);
    if (uploads.length > 1000) uploads = uploads.slice(-700);
    var saved = saveUploads(uploads);
    if (!saved) return { success: false, message: 'Gagal menyimpan. Storage penuh.' };
    notifyCallbacks('newUpload', upload);
    return { success: true, upload: upload };
  }

  function deleteUpload(uploadId) {
    var user = getCurrentUser();
    if (!user) return { success: false, message: 'Harus login.' };
    var uploads = getUploads();
    var upload = uploads.find(function(u) { return u.id === uploadId; });
    if (!upload) return { success: false, message: 'Upload tidak ditemukan.' };
    if (upload.uploader !== user.username && user.role !== 'owner' && user.role !== 'admin') {
      return { success: false, message: 'Tidak memiliki izin.' };
    }
    uploads = uploads.filter(function(u) { return u.id !== uploadId; });
    saveUploads(uploads);
    notifyCallbacks('deleteUpload', uploadId);
    return { success: true };
  }

  function getUploadById(uploadId) {
    return getUploads().find(function(u) { return u.id === uploadId; }) || null;
  }

  function getUploadsByGroup(group) {
    return getUploads().filter(function(u) { return u.group === group; });
  }

  function getUploadsByUser(username) {
    return getUploads().filter(function(u) { return u.uploader === username; });
  }

  function getUploadsByType(type) {
    return getUploads().filter(function(u) { return u.type === type; });
  }

  function getUploadsByDate(date) {
    var target = new Date(date).toDateString();
    return getUploads().filter(function(u) { return new Date(u.timestamp).toDateString() === target; });
  }

  function searchUploads(query) {
    if (!query) return getUploads();
    query = query.toLowerCase();
    return getUploads().filter(function(u) {
      return u.fileName.toLowerCase().indexOf(query) !== -1 ||
             u.uploader.toLowerCase().indexOf(query) !== -1 ||
             u.desc.toLowerCase().indexOf(query) !== -1 ||
             u.group.toLowerCase().indexOf(query) !== -1;
    });
  }

  function getUploadStats(group) {
    var uploads = group ? getUploadsByGroup(group) : getUploads();
    var today = new Date().toDateString();
    return {
      total: uploads.length,
      photos: uploads.filter(function(u) { return u.type === 'photo'; }).length,
      videos: uploads.filter(function(u) { return u.type === 'video'; }).length,
      files: uploads.filter(function(u) { return u.type === 'file'; }).length,
      today: uploads.filter(function(u) { return new Date(u.timestamp).toDateString() === today; }).length,
      totalSize: uploads.reduce(function(sum, u) { return sum + (u.size || 0); }, 0),
      topUploader: getTopUploader(uploads)
    };
  }

  function getTopUploader(uploads) {
    var counts = {};
    uploads.forEach(function(u) {
      counts[u.uploader] = (counts[u.uploader] || 0) + 1;
    });
    var top = null;
    var max = 0;
    Object.keys(counts).forEach(function(name) {
      if (counts[name] > max) { max = counts[name]; top = name; }
    });
    return top ? { username: top, count: max } : null;
  }

  function getGroups() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY_GROUPS) || JSON.stringify(DEFAULT_GROUPS)); }
    catch (e) { return DEFAULT_GROUPS.slice(); }
  }

  function saveGroups(groups) {
    try { localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(groups)); return true; }
    catch (e) { return false; }
  }

  function addGroup(groupName) {
    if (!groupName || groupName.trim() === '') return { success: false, message: 'Nama group tidak boleh kosong.' };
    var groups = getGroups();
    if (groups.indexOf(groupName) !== -1) return { success: false, message: 'Group sudah ada.' };
    groups.push(groupName);
    saveGroups(groups);
    notifyCallbacks('groupAdded', groupName);
    return { success: true };
  }

  function deleteGroup(groupName) {
    var groups = getGroups();
    var idx = groups.indexOf(groupName);
    if (idx === -1) return { success: false, message: 'Group tidak ditemukan.' };
    groups.splice(idx, 1);
    saveGroups(groups);
    var uploads = getUploads().filter(function(u) { return u.group !== groupName; });
    saveUploads(uploads);
    notifyCallbacks('groupDeleted', groupName);
    return { success: true };
  }

  function getGroupStats() {
    var groups = getGroups();
    var uploads = getUploads();
    var users = JSON.parse(localStorage.getItem('users') || '[]');
    return groups.map(function(g) {
      return {
        name: g,
        uploads: uploads.filter(function(u) { return u.group === g; }).length,
        members: users.filter(function(u) { return u.group === g; }).length,
        photos: uploads.filter(function(u) { return u.group === g && u.type === 'photo'; }).length,
        videos: uploads.filter(function(u) { return u.group === g && u.type === 'video'; }).length
      };
    });
  }

  function getSettings() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY_SETTINGS) || '{}'); }
    catch (e) { return {}; }
  }

  function saveSettings(settings) {
    try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings)); return true; }
    catch (e) { return false; }
  }

  function updateSetting(key, value) {
    var settings = getSettings();
    settings[key] = value;
    return saveSettings(settings);
  }

  function getSetting(key, defaultValue) {
    var settings = getSettings();
    return settings[key] !== undefined ? settings[key] : defaultValue;
  }

  function getStorageUsage() {
    var total = 0;
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      total += localStorage.getItem(key).length;
    }
    return {
      used: total,
      usedFormatted: formatBytes(total),
      maxFormatted: formatBytes(MAX_STORAGE_SIZE),
      percentage: Math.round((total / MAX_STORAGE_SIZE) * 100)
    };
  }

  function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    var k = 1024;
    var sizes = ['B', 'KB', 'MB', 'GB'];
    var i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  function createBackup() {
    try {
      var backup = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        uploads: getUploads(),
        users: JSON.parse(localStorage.getItem('users') || '[]'),
        messages: JSON.parse(localStorage.getItem('chatMessages') || '{}'),
        groups: getGroups(),
        settings: getSettings()
      };
      localStorage.setItem(STORAGE_KEY_BACKUP, JSON.stringify(backup));
      return { success: true, timestamp: backup.timestamp };
    } catch (e) {
      return { success: false, message: 'Gagal membuat backup. Storage penuh.' };
    }
  }

  function restoreBackup() {
    try {
      var backup = JSON.parse(localStorage.getItem(STORAGE_KEY_BACKUP) || 'null');
      if (!backup) return { success: false, message: 'Tidak ada backup.' };
      localStorage.setItem(STORAGE_KEY_UPLOADS, JSON.stringify(backup.uploads || []));
      localStorage.setItem('users', JSON.stringify(backup.users || []));
      localStorage.setItem('chatMessages', JSON.stringify(backup.messages || {}));
      localStorage.setItem(STORAGE_KEY_GROUPS, JSON.stringify(backup.groups || DEFAULT_GROUPS));
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(backup.settings || {}));
      notifyCallbacks('backupRestored', backup);
      return { success: true, timestamp: backup.timestamp };
    } catch (e) {
      return { success: false, message: 'Gagal restore backup.' };
    }
  }

  function clearAllData() {
    var user = getCurrentUser();
    if (!user || user.role !== 'owner') return { success: false, message: 'Hanya owner yang bisa menghapus semua data.' };
    try {
      var preserve = [STORAGE_KEY_BACKUP, 'users', 'currentUser'];
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (preserve.indexOf(key) === -1) keys.push(key);
      }
      keys.forEach(function(k) { localStorage.removeItem(k); });
      saveUploads([]);
      localStorage.setItem('chatMessages', '{}');
      notifyCallbacks('dataCleared', null);
      return { success: true };
    } catch (e) {
      return { success: false, message: 'Gagal menghapus data.' };
    }
  }

  function exportData(format) {
    format = format || 'json';
    var data = {
      uploads: getUploads(),
      groups: getGroups(),
      users: JSON.parse(localStorage.getItem('users') || '[]'),
      settings: getSettings(),
      exportedAt: new Date().toISOString()
    };
    if (format === 'json') return JSON.stringify(data, null, 2);
    return JSON.stringify(data);
  }

  function validateFile(file) {
    if (!file) return { valid: false, message: 'Tidak ada file.' };
    if (file.size > MAX_FILE_SIZE) return { valid: false, message: 'File terlalu besar. Maksimal ' + formatBytes(MAX_FILE_SIZE) + '.' };
    var allAllowed = ALLOWED_IMAGE_TYPES.concat(ALLOWED_VIDEO_TYPES);
    if (allAllowed.indexOf(file.type) === -1) return { valid: false, message: 'Tipe file tidak didukung.' };
    return { valid: true };
  }

  function readFileAsDataURL(file, callback) {
    if (!file) { callback(null, 'Tidak ada file.'); return; }
    var reader = new FileReader();
    reader.onload = function(e) { callback(e.target.result, null); };
    reader.onerror = function() { callback(null, 'Gagal membaca file.'); };
    reader.readAsDataURL(file);
  }

  function compressImageIfNeeded(dataUrl, maxWidth, quality, callback) {
    maxWidth = maxWidth || 1920;
    quality = quality || 0.8;
    var img = new Image();
    img.onload = function() {
      if (img.width <= maxWidth) { callback(dataUrl); return; }
      var canvas = document.createElement('canvas');
      var ratio = maxWidth / img.width;
      canvas.width = maxWidth;
      canvas.height = img.height * ratio;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      callback(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = function() { callback(dataUrl); };
    img.src = dataUrl;
  }

  function generateId() {
    return 'up_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  function onStorageChange(callback) {
    storageCallbacks.push(callback);
  }

  function notifyCallbacks(event, data) {
    storageCallbacks.forEach(function(cb) {
      try { cb(event, data); } catch (e) {}
    });
  }

  function init() {
    if (!localStorage.getItem(STORAGE_KEY_GROUPS)) {
      saveGroups(DEFAULT_GROUPS);
    }
    if (!localStorage.getItem(STORAGE_KEY_UPLOADS)) {
      saveUploads([]);
    }
  }

  return {
    init: init,
    addUpload: addUpload,
    deleteUpload: deleteUpload,
    getUploadById: getUploadById,
    getUploads: getUploads,
    getUploadsByGroup: getUploadsByGroup,
    getUploadsByUser: getUploadsByUser,
    getUploadsByType: getUploadsByType,
    getUploadsByDate: getUploadsByDate,
    searchUploads: searchUploads,
    getUploadStats: getUploadStats,
    getGroups: getGroups,
    addGroup: addGroup,
    deleteGroup: deleteGroup,
    getGroupStats: getGroupStats,
    getSettings: getSettings,
    getSetting: getSetting,
    updateSetting: updateSetting,
    getStorageUsage: getStorageUsage,
    createBackup: createBackup,
    restoreBackup: restoreBackup,
    clearAllData: clearAllData,
    exportData: exportData,
    validateFile: validateFile,
    readFileAsDataURL: readFileAsDataURL,
    compressImageIfNeeded: compressImageIfNeeded,
    onStorageChange: onStorageChange,
    formatBytes: formatBytes,
    DEFAULT_GROUPS: DEFAULT_GROUPS
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Storage;
}