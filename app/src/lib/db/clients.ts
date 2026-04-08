import { PrismaClient as AppClient } from ".prisma/client/app";
import { PrismaClient as GmoGatewayClient } from ".prisma/client/gmo-gateway";
import { PrismaClient as RetohubApiClient } from ".prisma/client/retohub-api";
import { PrismaClient as RetohubVendorClient } from ".prisma/client/retohub-vendor";
import { loadLocalConfig, buildConnectionUrl, type AppConfig } from "../config";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Singleton clients — initialized once on first access
let _appClient: any = null;
let _gmoGatewayClient: any = null;
let _retohubApiClient: any = null;
let _retohubVendorClient: any = null;
let _config: AppConfig | null = null;

function getConfig(): AppConfig {
  if (!_config) {
    _config = loadLocalConfig();
  }
  return _config;
}

export function getAppClient(): InstanceType<typeof AppClient> {
  if (!_appClient) {
    const config = getConfig();
    _appClient = new AppClient({
      datasourceUrl: buildConnectionUrl(config.app_db),
    });
  }
  return _appClient;
}

export function getGmoGatewayClient(): InstanceType<typeof GmoGatewayClient> {
  if (!_gmoGatewayClient) {
    const config = getConfig();
    _gmoGatewayClient = new GmoGatewayClient({
      datasourceUrl: buildConnectionUrl(config.gmo_gateway),
    });
  }
  return _gmoGatewayClient;
}

export function getRetohubApiClient(): InstanceType<typeof RetohubApiClient> {
  if (!_retohubApiClient) {
    const config = getConfig();
    _retohubApiClient = new RetohubApiClient({
      datasourceUrl: buildConnectionUrl(config.retohub_api),
    });
  }
  return _retohubApiClient;
}

export function getRetohubVendorClient(): InstanceType<typeof RetohubVendorClient> {
  if (!_retohubVendorClient) {
    const config = getConfig();
    _retohubVendorClient = new RetohubVendorClient({
      datasourceUrl: buildConnectionUrl(config.retohub_vendor),
    });
  }
  return _retohubVendorClient;
}

export function resetClients(): void {
  _appClient?.$disconnect();
  _gmoGatewayClient?.$disconnect();
  _retohubApiClient?.$disconnect();
  _retohubVendorClient?.$disconnect();
  _appClient = null;
  _gmoGatewayClient = null;
  _retohubApiClient = null;
  _retohubVendorClient = null;
  _config = null;
}
