import models from '../../../../shared/infrastructure/database/sequelize/models';
import { Repository as GroupsRepo } from './Repository';

const groupsRepo = new GroupsRepo(models);

export { groupsRepo };
