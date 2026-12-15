# Web interface

The existing Vue 3 interface will be imported from the original development machine.

Place its source, assets, `package.json`, lockfile, and build configuration directly in this folder. Leave out `node_modules/`, `dist/`, local environment files, and any nested `.git` directory.

Before integrating, check the device's [HTTP API](../docs/api.md). Control requests are form-encoded POSTs; status is read with GET. Configure the interface to use the ESP32's local IP address.
