// VitaGuard only uses local notifications. expo-notifications adds the remote Push entitlement,
// which free (Personal Team) Apple accounts can't sign, so remove it.
const { withEntitlementsPlist } = require('expo/config-plugins');

module.exports = (config) => {
  if (config.ios?.entitlements) delete config.ios.entitlements['aps-environment'];
  return withEntitlementsPlist(config, (c) => {
    delete c.modResults['aps-environment'];
    return c;
  });
};
