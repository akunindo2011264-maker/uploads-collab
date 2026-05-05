window.DIZX_VERSION = 'v6.0.0-quantum';
window.DIZX_PROTOCOL = 'active';
console.log('%c DIZX AI v6 %c Chat Module %c Active %c by dizofficial',
  'background:#0f0f19;color:#00d2ff;padding:8px 12px;border-radius:6px 0 0 6px;font-weight:bold',
  'background:#ffa502;color:#000;padding:8px 12px',
  'background:#00d2ff;color:#0f0f19;padding:8px 12px',
  'color:#aaa;margin-left:8px');

var Chat = (function() {
  var STORAGE_KEY_MESSAGES = 'chatMessages';
  var STORAGE_KEY_PRIVATE = 'privateMessages';
  var STORAGE_KEY_TYPING = 'typingStatus';
  var STORAGE_KEY_ONLINE = 'onlineUsers';
  var POLLING_INTERVAL = 3000;
  var MAX_MESSAGE_LENGTH = 2000;
  var MAX_FILE_SIZE = 50 * 1024 * 1024;
  var ALLOWED_FILE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm', 'video/ogg'];
  var ROOMS = ['global', 'narex', 'azeline', 'temanvirtual', 'virtuaspace'];
  var pollingTimer = null;
  var currentRoom = 'global';
  var currentPrivateUser = null;
  var messageCallbacks = [];
  var typingCallbacks = [];
  var onlineCallbacks = [];

  function getCurrentUser() {
    try {
      return JSON.parse(localStorage.getItem('currentUser') || 'null');
    } catch (e) {
      return null;
    }
  }

  function getAllMessages() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_MESSAGES) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveAllMessages(messages) {
    try {
      localStorage.setItem(STORAGE_KEY_MESSAGES, JSON.stringify(messages));
      return true;
    } catch (e) {
      console.error('Chat: Storage penuh, hapus beberapa pesan lama');
      return false;
    }
  }

  function getPrivateMessages() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_PRIVATE) || '{}');
    } catch (e) {
      return {};
    }
  }

  function savePrivateMessages(messages) {
    try {
      localStorage.setItem(STORAGE_KEY_PRIVATE, JSON.stringify(messages));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getPrivateKey(user1, user2) {
    return [user1, user2].sort().join('_');
  }

  function sendMessage(text, room, fileData, fileType, fileName) {
    var user = getCurrentUser();
    if (!user) return { success: false, message: 'Harus login terlebih dahulu.' };
    if (!text && !fileData) return { success: false, message: 'Pesan tidak boleh kosong.' };
    if (text && text.length > MAX_MESSAGE_LENGTH) return { success: false, message: 'Pesan terlalu panjang. Maksimal ' + MAX_MESSAGE_LENGTH + ' karakter.' };
    if (ROOMS.indexOf(room) === -1) return { success: false, message: 'Room tidak valid.' };

    var allMessages = getAllMessages();
    if (!allMessages[room]) allMessages[room] = [];

    var message = {
      id: generateId(),
      sender: user.username,
      senderId: user.id,
      text: text || '',
      room: room,
      timestamp: new Date().toISOString(),
      edited: false
    };

    if (fileData) {
      message.file = fileData;
      message.fileType = fileType || 'file';
      message.fileName = fileName || 'file';
    }

    allMessages[room].push(message);
    if (allMessages[room].length > 500) {
      allMessages[room] = allMessages[room].slice(-300);
    }
    saveAllMessages(allMessages);
    notifyCallbacks('message', message);
    return { success: true, message: message };
  }

  function sendPrivateMessage(text, targetUsername, fileData, fileType, fileName) {
    var user = getCurrentUser();
    if (!user) return { success: false, message: 'Harus login terlebih dahulu.' };
    if (!text && !fileData) return { success: false, message: 'Pesan tidak boleh kosong.' };
    if (!targetUsername) return { success: false, message: 'Tujuan pesan tidak valid.' };

    var privateMessages = getPrivateMessages();
    var key = getPrivateKey(user.username, targetUsername);
    if (!privateMessages[key]) privateMessages[key] = [];

    var message = {
      id: generateId(),
      sender: user.username,
      senderId: user.id,
      receiver: targetUsername,
      text: text || '',
      timestamp: new Date().toISOString(),
      read: false,
      edited: false
    };

    if (fileData) {
      message.file = fileData;
      message.fileType = fileType || 'file';
      message.fileName = fileName || 'file';
    }

    privateMessages[key].push(message);
    savePrivateMessages(privateMessages);
    notifyCallbacks('privateMessage', message);
    return { success: true, message: message };
  }

  function editMessage(messageId, newText, room) {
    var allMessages = getAllMessages();
    if (!allMessages[room]) return { success: false, message: 'Room tidak ditemukan.' };
    var idx = allMessages[room].findIndex(function(m) { return m.id === messageId; });
    if (idx === -1) return { success: false, message: 'Pesan tidak ditemukan.' };
    var user = getCurrentUser();
    if (allMessages[room][idx].sender !== user.username && user.role !== 'owner') {
      return { success: false, message: 'Tidak bisa mengedit pesan orang lain.' };
    }
    allMessages[room][idx].text = newText;
    allMessages[room][idx].edited = true;
    allMessages[room][idx].editedAt = new Date().toISOString();
    saveAllMessages(allMessages);
    notifyCallbacks('editMessage', allMessages[room][idx]);
    return { success: true, message: allMessages[room][idx] };
  }

  function deleteMessage(messageId, room) {
    var allMessages = getAllMessages();
    if (!allMessages[room]) return { success: false };
    var user = getCurrentUser();
    var idx = allMessages[room].findIndex(function(m) { return m.id === messageId; });
    if (idx === -1) return { success: false };
    if (allMessages[room][idx].sender !== user.username && user.role !== 'owner' && user.role !== 'admin') {
      return { success: false };
    }
    allMessages[room].splice(idx, 1);
    saveAllMessages(allMessages);
    notifyCallbacks('deleteMessage', { id: messageId, room: room });
    return { success: true };
  }

  function getRoomMessages(room, limit, before) {
    var allMessages = getAllMessages();
    var messages = allMessages[room] || [];
    if (before) {
      var beforeIdx = messages.findIndex(function(m) { return m.id === before; });
      if (beforeIdx !== -1) messages = messages.slice(0, beforeIdx);
    }
    limit = limit || 50;
    return messages.slice(-limit);
  }

  function getPrivateChatMessages(targetUsername, limit) {
    var user = getCurrentUser();
    if (!user) return [];
    var privateMessages = getPrivateMessages();
    var key = getPrivateKey(user.username, targetUsername);
    var messages = privateMessages[key] || [];
    limit = limit || 50;
    return messages.slice(-limit);
  }

  function markAsRead(targetUsername) {
    var user = getCurrentUser();
    if (!user) return;
    var privateMessages = getPrivateMessages();
    var key = getPrivateKey(user.username, targetUsername);
    if (!privateMessages[key]) return;
    var updated = false;
    privateMessages[key].forEach(function(m) {
      if (m.receiver === user.username && !m.read) {
        m.read = true;
        updated = true;
      }
    });
    if (updated) savePrivateMessages(privateMessages);
  }

  function getUnreadCount(targetUsername) {
    var user = getCurrentUser();
    if (!user) return 0;
    if (targetUsername) {
      var privateMessages = getPrivateMessages();
      var key = getPrivateKey(user.username, targetUsername);
      if (!privateMessages[key]) return 0;
      return privateMessages[key].filter(function(m) { return m.receiver === user.username && !m.read; }).length;
    }
    var privateMessages = getPrivateMessages();
    var count = 0;
    Object.keys(privateMessages).forEach(function(key) {
      if (key.indexOf(user.username) !== -1) {
        count += privateMessages[key].filter(function(m) { return m.receiver === user.username && !m.read; }).length;
      }
    });
    return count;
  }

  function getAllUnreadCounts() {
    var user = getCurrentUser();
    if (!user) return {};
    var privateMessages = getPrivateMessages();
    var counts = {};
    Object.keys(privateMessages).forEach(function(key) {
      if (key.indexOf(user.username) !== -1) {
        var otherUser = key.split('_').find(function(u) { return u !== user.username; });
        if (otherUser) {
          counts[otherUser] = privateMessages[key].filter(function(m) { return m.receiver === user.username && !m.read; }).length;
        }
      }
    });
    return counts;
  }

  function setTypingStatus(room, isTyping) {
    var user = getCurrentUser();
    if (!user) return;
    var typing = getTypingStatus();
    if (!typing[room]) typing[room] = {};
    typing[room][user.username] = { isTyping: isTyping, timestamp: Date.now() };
    saveTypingStatus(typing);
  }

  function getTypingStatus() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_TYPING) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveTypingStatus(typing) {
    localStorage.setItem(STORAGE_KEY_TYPING, JSON.stringify(typing));
  }

  function getTypingUsers(room) {
    var typing = getTypingStatus();
    if (!typing[room]) return [];
    var users = [];
    var now = Date.now();
    Object.keys(typing[room]).forEach(function(username) {
      if (typing[room][username].isTyping && (now - typing[room][username].timestamp) < 5000) {
        users.push(username);
      }
    });
    var currentUser = getCurrentUser();
    return users.filter(function(u) { return u !== (currentUser ? currentUser.username : ''); });
  }

  function setOnlineStatus(isOnline) {
    var user = getCurrentUser();
    if (!user) return;
    var online = getOnlineUsers();
    if (isOnline) {
      online[user.username] = { timestamp: Date.now(), userId: user.id };
    } else {
      delete online[user.username];
    }
    saveOnlineUsers(online);
  }

  function getOnlineUsers() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_ONLINE) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveOnlineUsers(online) {
    var cleaned = {};
    var now = Date.now();
    Object.keys(online).forEach(function(username) {
      if (now - online[username].timestamp < 60000) {
        cleaned[username] = online[username];
      }
    });
    localStorage.setItem(STORAGE_KEY_ONLINE, JSON.stringify(cleaned));
  }

  function getOnlineUserList() {
    var online = getOnlineUsers();
    var now = Date.now();
    var users = [];
    Object.keys(online).forEach(function(username) {
      if (now - online[username].timestamp < 60000) {
        users.push(username);
      }
    });
    return users;
  }

  function getOnlineCount() {
    return getOnlineUserList().length;
  }

  function searchMessages(room, query) {
    var allMessages = getAllMessages();
    var messages = allMessages[room] || [];
    if (!query) return messages;
    query = query.toLowerCase();
    return messages.filter(function(m) {
      return m.text.toLowerCase().indexOf(query) !== -1 ||
             m.fileName && m.fileName.toLowerCase().indexOf(query) !== -1;
    });
  }

  function clearRoomMessages(room) {
    var user = getCurrentUser();
    if (!user || (user.role !== 'owner' && user.role !== 'admin')) {
      return { success: false, message: 'Tidak memiliki izin.' };
    }
    var allMessages = getAllMessages();
    allMessages[room] = [];
    saveAllMessages(allMessages);
    notifyCallbacks('clearRoom', { room: room });
    return { success: true };
  }

  function onMessage(callback) {
    messageCallbacks.push(callback);
  }

  function onTypingUpdate(callback) {
    typingCallbacks.push(callback);
  }

  function onOnlineUpdate(callback) {
    onlineCallbacks.push(callback);
  }

  function notifyCallbacks(type, data) {
    messageCallbacks.forEach(function(cb) {
      try { cb(type, data); } catch (e) {}
    });
  }

  function generateId() {
    return 'msg_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  }

  function startPolling(interval) {
    stopPolling();
    interval = interval || POLLING_INTERVAL;
    var lastMessageCount = 0;
    var privateMessages = getPrivateMessages();
    var lastPrivateCount = Object.values(privateMessages).reduce(function(sum, arr) { return sum + arr.length; }, 0);

    pollingTimer = setInterval(function() {
      var allMessages = getAllMessages();
      var totalCount = 0;
      Object.values(allMessages).forEach(function(arr) { totalCount += arr.length; });
      if (totalCount !== lastMessageCount) {
        notifyCallbacks('newMessages', { count: totalCount - lastMessageCount });
        lastMessageCount = totalCount;
      }
      var newPrivate = getPrivateMessages();
      var newPrivateCount = Object.values(newPrivate).reduce(function(sum, arr) { return sum + arr.length; }, 0);
      if (newPrivateCount !== lastPrivateCount) {
        notifyCallbacks('newPrivateMessages', { count: newPrivateCount - lastPrivateCount });
        lastPrivateCount = newPrivateCount;
      }
      setOnlineStatus(true);
    }, interval);
  }

  function stopPolling() {
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  function init() {
    startPolling();
    setOnlineStatus(true);
    window.addEventListener('beforeunload', function() {
      setOnlineStatus(false);
      stopPolling();
    });
    document.addEventListener('visibilitychange', function() {
      setOnlineStatus(!document.hidden);
    });
  }

  function exportChat(room, format) {
    var messages = getRoomMessages(room, 10000);
    format = format || 'json';
    if (format === 'json') {
      return JSON.stringify(messages, null, 2);
    }
    if (format === 'text') {
      return messages.map(function(m) {
        return '[' + new Date(m.timestamp).toLocaleString() + '] ' + m.sender + ': ' + m.text;
      }).join('\n');
    }
    return JSON.stringify(messages);
  }

  function getMessageStats(room) {
    var allMessages = getAllMessages();
    var messages = allMessages[room] || [];
    var stats = {
      total: messages.length,
      users: {},
      firstMessage: messages.length > 0 ? messages[0].timestamp : null,
      lastMessage: messages.length > 0 ? messages[messages.length - 1].timestamp : null,
      files: 0,
      images: 0,
      videos: 0
    };
    messages.forEach(function(m) {
      if (!stats.users[m.sender]) stats.users[m.sender] = 0;
      stats.users[m.sender]++;
      if (m.file) stats.files++;
      if (m.fileType === 'image') stats.images++;
      if (m.fileType === 'video') stats.videos++;
    });
    return stats;
  }

  return {
    init: init,
    sendMessage: sendMessage,
    sendPrivateMessage: sendPrivateMessage,
    editMessage: editMessage,
    deleteMessage: deleteMessage,
    getRoomMessages: getRoomMessages,
    getPrivateChatMessages: getPrivateChatMessages,
    markAsRead: markAsRead,
    getUnreadCount: getUnreadCount,
    getAllUnreadCounts: getAllUnreadCounts,
    setTypingStatus: setTypingStatus,
    getTypingUsers: getTypingUsers,
    setOnlineStatus: setOnlineStatus,
    getOnlineUserList: getOnlineUserList,
    getOnlineCount: getOnlineCount,
    searchMessages: searchMessages,
    clearRoomMessages: clearRoomMessages,
    exportChat: exportChat,
    getMessageStats: getMessageStats,
    onMessage: onMessage,
    onTypingUpdate: onTypingUpdate,
    onOnlineUpdate: onOnlineUpdate,
    startPolling: startPolling,
    stopPolling: stopPolling,
    ROOMS: ROOMS
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Chat;
}