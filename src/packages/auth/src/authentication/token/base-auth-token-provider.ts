import { JwtPayload } from 'jsonwebtoken';
import { AuthToken } from '../entities/index.js';
import { UserProfile } from '../../user-profile.js';

export interface BaseAuthTokenProvider {
	generateToken: (user: UserProfile<unknown>) => Promise<AuthToken>;
	decodeToken: (authToken: string) => Promise<JwtPayload>;
	stepUpToken: (existingTokenPayload: JwtPayload) => Promise<AuthToken>;
}
