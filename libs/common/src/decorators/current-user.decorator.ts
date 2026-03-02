import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Prisma } from '@prisma/client';


// This function extracts the current user from the given ExecutionContext
const getCurrentClientByContext = (context: ExecutionContext): Prisma.ClientCreateInput=> {
  if (context.getType() === 'http') {
    // If the context is HTTP-based, return the user directly from the request object
  return context.switchToHttp().getRequest().user;
  }

  // console.log('Current context is not HTTP-based, unable to retrieve user information.');
  
  // Return null if user information is not found in the context
  return null;
};

// Custom decorator to retrieve the current user using the getCurrentUserByContext function
export const CurrentClient = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    getCurrentClientByContext(context),
);
