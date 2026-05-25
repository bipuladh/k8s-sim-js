import { Controller, Get, Query } from '@nestjs/common';

/**
 * Serves /api/accounts_mgmt/v1/* (e.g. subscriptions) for OpenShift Console.
 */
@Controller('accounts_mgmt/v1')
export class AccountsMgmtController {
  @Get('subscriptions')
  listSubscriptions(
    @Query('page') page?: string,
    @Query('search') search?: string,
  ) {
    return {
      kind: 'SubscriptionList',
      page: parseInt(page || '1', 10),
      size: 0,
      total: 0,
      items: [],
    };
  }
}
