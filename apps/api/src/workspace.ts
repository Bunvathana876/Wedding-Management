import { GovernanceController } from './governance/staff';
import { GuestsController, RsvpController } from './coordination/guests';
import { SharedPlansController } from './coordination/sharing';
import { ChecklistController } from './coordination/checklist';
import { NotificationsController } from './coordination/notifications';
import { BudgetController } from './budget/budget';
import { Controller, ForbiddenException, Get, Module, Req, UseGuards } from '@nestjs/common';
import { WeddingsController } from './planning/weddings';
import { Role } from '@prisma/client';
import { AuthModule, AuthRequest, SessionGuard } from './auth';
import { Database } from './database';

function allow(req: AuthRequest, ...roles: Role[]) {
  if (!roles.includes(req.account.role)) throw new ForbiddenException();
}

@UseGuards(SessionGuard)
@Controller()
class StaffController {
  constructor(private db: Database) {}
  @Get('admin/accounts/count')
  async accounts(@Req() req: AuthRequest) {
    allow(req, Role.ADMIN);
    return { accounts: await this.db.user.count() };
  }
  @Get('reports/weddings/count')
  async summary(@Req() req: AuthRequest) {
    allow(req, Role.ADMIN, Role.MANAGER);
    return { weddings: await this.db.wedding.count() };
  }
}

@Module({
  imports: [AuthModule],
  controllers: [
    WeddingsController,
    BudgetController,
    StaffController,
    GovernanceController,
    GuestsController,
    RsvpController,
    ChecklistController,
    SharedPlansController,
    NotificationsController,
  ],
})
export class WorkspaceModule {}
