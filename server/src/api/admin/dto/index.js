function toAdminListItem(admin, activeSessions) {
  return {
    ...admin,
    role: admin.role || 'owner',
    activeSessions
  };
}

module.exports = { toAdminListItem };
