import { Reflector } from '@nestjs/core';

// Custom decorator to assign roles to routes or handlers
export const Roles = Reflector.createDecorator<string[]>();
