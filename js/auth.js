window.DIZX_VERSION = 'v6.0.0-quantum';
window.DIZX_PROTOCOL = 'active';
console.log('%c DIZX AI v6 %c Auth Module %c Active %c by dizofficial',
  'background:#0f0f19;color:#00d2ff;padding:8px 12px;border-radius:6px 0 0 6px;font-weight:bold',
  'background:#2ed573;color:#000;padding:8px 12px',
  'background:#00d2ff;color:#0f0f19;padding:8px 12px',
  'color:#aaa;margin-left:8px');

var Auth = (function() {
  var STORAGE_KEY_USERS = 'users';
  var STORAGE_KEY_CURRENT_USER = 'currentUser';
  var STORAGE_KEY_REMEMBERED = 'rememberedUser';
  var STORAGE_KEY_SESSION = 'sessionToken';
  var STORAGE_KEY_LOGS = 'authLogs';
  var DEFAULT_GROUPS = ['Narex', 'Azeline', 'TemanVirtual', 'VirtuaSpace'];
  var SESSION_TIMEOUT = 30 * 60 * 1000;
  var MAX_LOGIN_ATTEMPTS = 5;
  var LOCKOUT_DURATION = 15 * 60 * 1000;

  function initStars() {
    var container = document.getElementById('stars');
    if (!container) return;
    var count = 180;
    for (var i = 0; i < count; i++) {
      var star = document.createElement('div');
      var type = Math.random();
      if (type < 0.08) star.classList.add('star', 'blue');
      else if (type < 0.2) star.classList.add('star', 'bright');
      else star.classList.add('star');
      var size = Math.random() * 4 + 1;
      star.style.width = size + 'px';
      star.style.height = size + 'px';
      star.style.left = Math.random() * 100 + '%';
      star.style.top = Math.random() * 100 + '%';
      star.style.setProperty('--duration', (Math.random() * 4 + 2) + 's');
      star.style.setProperty('--delay', (Math.random() * 8) + 's');
      container.appendChild(star);
    }
  }

  function toggleMenu() {
    var menu = document.getElementById('navMenu');
    var hamburger = document.getElementById('hamburger');
    if (!menu) return;
    menu.classList.toggle('active');
    if (hamburger) hamburger.classList.toggle('active');
  }

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || '[]');
    } catch (e) {
      console.error('Auth: Gagal membaca data users', e);
      return [];
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
      return true;
    } catch (e) {
      console.error('Auth: Gagal menyimpan data users', e);
      return false;
    }
  }

  function getCurrentUser() {
    try {
      var user = JSON.parse(localStorage.getItem(STORAGE_KEY_CURRENT_USER) || 'null');
      if (user && !isSessionValid()) {
        logout();
        return null;
      }
      return user;
    } catch (e) {
      return null;
    }
  }

  function saveCurrentUser(user) {
    try {
      localStorage.setItem(STORAGE_KEY_CURRENT_USER, JSON.stringify(user));
      updateSession();
      addLog(user.username, 'login');
      return true;
    } catch (e) {
      return false;
    }
  }

  function isSessionValid() {
    var sessionTime = localStorage.getItem(STORAGE_KEY_SESSION);
    if (!sessionTime) return false;
    var now = Date.now();
    var diff = now - parseInt(sessionTime);
    return diff < SESSION_TIMEOUT;
  }

  function updateSession() {
    localStorage.setItem(STORAGE_KEY_SESSION, Date.now().toString());
  }

  function checkSession() {
    if (!isSessionValid()) {
      logout();
      window.location.href = 'login.html';
      return false;
    }
    updateSession();
    return true;
  }

  function getLoginAttempts(username) {
    try {
      var attempts = JSON.parse(localStorage.getItem('loginAttempts') || '{}');
      return attempts[username] || { count: 0, lastAttempt: 0 };
    } catch (e) {
      return { count: 0, lastAttempt: 0 };
    }
  }

  function saveLoginAttempts(username, attempts) {
    try {
      var all = JSON.parse(localStorage.getItem('loginAttempts') || '{}');
      all[username] = attempts;
      localStorage.setItem('loginAttempts', JSON.stringify(all));
    } catch (e) {
      console.error('Auth: Gagal menyimpan login attempts', e);
    }
  }

  function resetLoginAttempts(username) {
    saveLoginAttempts(username, { count: 0, lastAttempt: 0 });
  }

  function login(usernameOrPhone, password) {
    if (!usernameOrPhone || !password) {
      return { success: false, message: 'Username dan password wajib diisi.' };
    }

    var attempts = getLoginAttempts(usernameOrPhone);
    var now = Date.now();
    if (attempts.count >= MAX_LOGIN_ATTEMPTS) {
      var timeSinceLock = now - attempts.lastAttempt;
      if (timeSinceLock < LOCKOUT_DURATION) {
        var remaining = Math.ceil((LOCKOUT_DURATION - timeSinceLock) / 60000);
        return { success: false, message: 'Akun terkunci. Coba lagi dalam ' + remaining + ' menit.' };
      } else {
        resetLoginAttempts(usernameOrPhone);
      }
    }

    var users = getUsers();
    var user = users.find(function (u) {
      return (u.username === usernameOrPhone || u.phone === usernameOrPhone) && u.password === password;
    });

    if (!user) {
      attempts.count++;
      attempts.lastAttempt = now;
      saveLoginAttempts(usernameOrPhone, attempts);
      var remainingAttempts = MAX_LOGIN_ATTEMPTS - attempts.count;
      if (remainingAttempts <= 0) {
        return { success: false, message: 'Terlalu banyak percobaan. Akun terkunci selama 15 menit.' };
      }
      return { success: false, message: 'Username atau password salah. ' + remainingAttempts + ' percobaan tersisa.' };
    }

    resetLoginAttempts(usernameOrPhone);
    saveCurrentUser(user);

    if (document.getElementById('rememberMe') && document.getElementById('rememberMe').checked) {
      localStorage.setItem(STORAGE_KEY_REMEMBERED, JSON.stringify({ username: user.username }));
    } else {
      localStorage.removeItem(STORAGE_KEY_REMEMBERED);
    }

    return { success: true, user: user };
  }

  function register(username, phone, password, options) {
    options = options || {};
    if (!username || !phone || !password) {
      return { success: false, message: 'Semua field wajib diisi.' };
    }
    if (username.length < 4) {
      return { success: false, message: 'Username minimal 4 karakter.' };
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return { success: false, message: 'Username hanya boleh huruf, angka, dan underscore.' };
    }
    if (!/^08[0-9]{8,11}$/.test(phone)) {
      return { success: false, message: 'Format nomor telepon tidak valid. Gunakan 08xxxxxxxxxx.' };
    }
    if (password.length < 6) {
      return { success: false, message: 'Password minimal 6 karakter.' };
    }

    var users = getUsers();
    if (users.find(function (u) { return u.username === username; })) {
      return { success: false, message: 'Username sudah digunakan.' };
    }
    if (users.find(function (u) { return u.phone === phone; })) {
      return { success: false, message: 'Nomor telepon sudah terdaftar.' };
    }

    var newUser = {
      id: Date.now(),
      username: username,
      phone: phone,
      password: password,
      role: users.length === 0 ? 'owner' : (options.role || 'member'),
      group: options.group || '',
      adminGroup: options.adminGroup || '',
      bio: options.bio || '',
      profilePic: options.profilePic || '',
      joinDate: new Date().toISOString(),
      status: 'active'
    };

    users.push(newUser);
    saveUsers(users);
    addLog(username, 'register');
    return { success: true, user: newUser };
  }

  function logout() {
    try {
      var user = getCurrentUser();
      if (user) addLog(user.username, 'logout');
      localStorage.removeItem(STORAGE_KEY_CURRENT_USER);
      localStorage.removeItem(STORAGE_KEY_SESSION);
    } catch (e) {
      console.error('Auth: Gagal logout', e);
    }
  }

  function updateProfile(updates) {
    var user = getCurrentUser();
    if (!user) return { success: false, message: 'Tidak ada user aktif.' };

    var users = getUsers();
    var idx = users.findIndex(function (u) { return u.id === user.id; });
    if (idx === -1) return { success: false, message: 'User tidak ditemukan.' };

    if (updates.username && updates.username !== user.username) {
      if (users.find(function (u) { return u.username === updates.username && u.id !== user.id; })) {
        return { success: false, message: 'Username sudah digunakan.' };
      }
    }

    for (var key in updates) {
      if (updates.hasOwnProperty(key)) {
        user[key] = updates[key];
        users[idx][key] = updates[key];
      }
    }

    saveUsers(users);
    saveCurrentUser(user);
    return { success: true, user: user };
  }

  function changePassword(oldPassword, newPassword) {
    var user = getCurrentUser();
    if (!user) return { success: false, message: 'Tidak ada user aktif.' };
    if (user.password !== oldPassword) return { success: false, message: 'Password lama salah.' };
    if (newPassword.length < 6) return { success: false, message: 'Password baru minimal 6 karakter.' };
    return updateProfile({ password: newPassword });
  }

  function getUserById(id) {
    var users = getUsers();
    return users.find(function (u) { return u.id === id; }) || null;
  }

  function getUserByUsername(username) {
    var users = getUsers();
    return users.find(function (u) { return u.username === username; }) || null;
  }

  function promoteToAdmin(userId, adminGroup) {
    var user = getCurrentUser();
    if (!user || user.role !== 'owner') return { success: false, message: 'Hanya owner yang bisa mempromosikan admin.' };
    var users = getUsers();
    var idx = users.findIndex(function (u) { return u.id === userId; });
    if (idx === -1) return { success: false, message: 'User tidak ditemukan.' };
    users[idx].role = 'admin';
    users[idx].adminGroup = adminGroup || users[idx].group || DEFAULT_GROUPS[0];
    users[idx].group = users[idx].adminGroup;
    saveUsers(users);
    addLog(user.username, 'promote ' + users[idx].username + ' to admin');
    return { success: true };
  }

  function demoteToMember(userId) {
    var user = getCurrentUser();
    if (!user || user.role !== 'owner') return { success: false, message: 'Hanya owner yang bisa menurunkan admin.' };
    var users = getUsers();
    var idx = users.findIndex(function (u) { return u.id === userId; });
    if (idx === -1) return { success: false, message: 'User tidak ditemukan.' };
    users[idx].role = 'member';
    users[idx].adminGroup = '';
    saveUsers(users);
    addLog(user.username, 'demote ' + users[idx].username + ' to member');
    return { success: true };
  }

  function deleteUser(userId) {
    var currentUser = getCurrentUser();
    if (!currentUser || currentUser.role !== 'owner') return { success: false, message: 'Hanya owner yang bisa menghapus user.' };
    if (currentUser.id === userId) return { success: false, message: 'Tidak bisa menghapus akun sendiri.' };
    var users = getUsers().filter(function (u) { return u.id !== userId; });
    saveUsers(users);
    addLog(currentUser.username, 'delete user ' + userId);
    return { success: true };
  }

  function getAllUsers() {
    return getUsers();
  }

  function getUsersByRole(role) {
    return getUsers().filter(function (u) { return u.role === role; });
  }

  function getUsersByGroup(group) {
    return getUsers().filter(function (u) { return u.group === group; });
  }

  function addLog(username, action) {
    try {
      var logs = JSON.parse(localStorage.getItem(STORAGE_KEY_LOGS) || '[]');
      logs.push({
        username: username,
        action: action,
        timestamp: new Date().toISOString(),
        ip: 'local'
      });
      if (logs.length > 1000) logs = logs.slice(-500);
      localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(logs));
    } catch (e) {}
  }

  function getLogs() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY_LOGS) || '[]');
    } catch (e) {
      return [];
    }
  }

  function requireAuth() {
    var user = getCurrentUser();
    if (!user) {
      window.location.href = 'login.html';
      return null;
    }
    if (!checkSession()) return null;
    return user;
  }

  function requireRole(role) {
    var user = requireAuth();
    if (!user) return null;
    if (user.role !== role) {
      window.location.href = 'dashboard.html';
      return null;
    }
    return user;
  }

  function requireOwner() {
    return requireRole('owner');
  }

  function requireAdmin() {
    var user = requireAuth();
    if (!user) return null;
    if (user.role !== 'admin' && user.role !== 'owner') {
      window.location.href = 'dashboard.html';
      return null;
    }
    return user;
  }

  function init() {
    initStars();
    var remembered = localStorage.getItem(STORAGE_KEY_REMEMBERED);
    if (remembered) {
      try {
        var ru = JSON.parse(remembered);
        var user = getUsers().find(function (u) { return u.username === ru.username; });
        if (user && !getCurrentUser()) {
          saveCurrentUser(user);
        }
      } catch (e) {}
    }
  }

  return {
    init: init,
    login: login,
    register: register,
    logout: logout,
    getCurrentUser: getCurrentUser,
    updateProfile: updateProfile,
    changePassword: changePassword,
    getUserById: getUserById,
    getUserByUsername: getUserByUsername,
    promoteToAdmin: promoteToAdmin,
    demoteToMember: demoteToMember,
    deleteUser: deleteUser,
    getAllUsers: getAllUsers,
    getUsersByRole: getUsersByRole,
    getUsersByGroup: getUsersByGroup,
    requireAuth: requireAuth,
    requireRole: requireRole,
    requireOwner: requireOwner,
    requireAdmin: requireAdmin,
    getLogs: getLogs,
    checkSession: checkSession
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Auth;
}