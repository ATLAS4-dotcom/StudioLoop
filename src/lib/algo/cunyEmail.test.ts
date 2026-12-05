// Tests for CUNY domain detection and college proof (the rules behind the "Verified" pill).
import { describe, expect, it } from 'vitest';
import { BMCC_STUDENT_DOMAINS, collegeProvedBy, cunyDomain, verifiedCunyEmail } from './cunyEmail';

describe('cunyDomain', () => {
  it.each([
    ['jasmine.rivera31@login.cuny.edu', 'login.cuny.edu'],
    [' Jasmine.Rivera31@LOGIN.CUNY.EDU ', 'login.cuny.edu'],
    ['jrivera@cuny.edu', 'cuny.edu'],
    ['jrivera031@stu-mail.bmcc.cuny.edu', 'stu-mail.bmcc.cuny.edu'],
    ['JRIVERA031@Stu.Bmcc.Cuny.Edu', 'stu.bmcc.cuny.edu'],
  ])('%j is on %s', (email, domain) => {
    expect(cunyDomain(email)).toBe(domain);
  });

  it.each(['jrivera@gmail.com', 'jrivera@bmcc.cuny.edu', 'jrivera@stu.bmcc.cuny.edu.evil.com', '', 'not an email'])('%j is not a CUNY address', (email) => {
    expect(cunyDomain(email)).toBeNull();
  });
});

describe('collegeProvedBy', () => {
  it('a BMCC student address proves BMCC', () => {
    for (const d of BMCC_STUDENT_DOMAINS) expect(collegeProvedBy('jrivera031@' + d)).toBe('BMCC');
    expect(collegeProvedBy(' JRIVERA031@STU.BMCC.CUNY.EDU ')).toBe('BMCC');
  });

  it('the shared CUNY domains prove no college', () => {
    expect(collegeProvedBy('jasmine.rivera31@login.cuny.edu')).toBeNull();
    expect(collegeProvedBy('jrivera@cuny.edu')).toBeNull();
  });

  it('a look-alike proves nothing', () => {
    expect(collegeProvedBy('jrivera@bmcc.cuny.edu')).toBeNull();
    expect(collegeProvedBy('jrivera@stu.bmcc.cuny.edu.evil.com')).toBeNull();
  });
});

describe('verifiedCunyEmail (the publish and offer rule)', () => {
  it('a signed-in CUNY email counts; anonymous sessions, missing or non-CUNY emails do not', () => {
    expect(verifiedCunyEmail({ is_anonymous: false, email: 'Ana.Perez@login.cuny.edu' })).toBe('ana.perez@login.cuny.edu');
    expect(verifiedCunyEmail({ email: 'jdoe@stu.bmcc.cuny.edu' })).toBe('jdoe@stu.bmcc.cuny.edu');
    expect(verifiedCunyEmail({ is_anonymous: true, email: 'ana.perez@login.cuny.edu' })).toBeNull();
    expect(verifiedCunyEmail({ is_anonymous: true })).toBeNull();
    expect(verifiedCunyEmail({ is_anonymous: false, email: '' })).toBeNull();
    expect(verifiedCunyEmail({ is_anonymous: false, email: 'ana@gmail.com' })).toBeNull();
    expect(verifiedCunyEmail({ is_anonymous: false, email: 42 })).toBeNull();
  });
});
