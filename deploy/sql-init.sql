-- Idempotent: creates the application database and a login that owns only that database,
-- so the API never runs as sa. Run by the sql-init service on every start.
-- Variables (sqlcmd -v): DbName, AppLogin, AppPassword
IF DB_ID(N'$(DbName)') IS NULL
    CREATE DATABASE [$(DbName)];
GO

IF SUSER_ID(N'$(AppLogin)') IS NULL
    CREATE LOGIN [$(AppLogin)] WITH PASSWORD = N'$(AppPassword)', CHECK_POLICY = ON, DEFAULT_DATABASE = [$(DbName)];
ELSE
    ALTER LOGIN [$(AppLogin)] WITH PASSWORD = N'$(AppPassword)';
GO

USE [$(DbName)];
GO

IF USER_ID(N'$(AppLogin)') IS NULL
    CREATE USER [$(AppLogin)] FOR LOGIN [$(AppLogin)];
GO

-- db_owner on this database only: EF Core migrations need DDL. No server-level rights.
IF IS_ROLEMEMBER(N'db_owner', N'$(AppLogin)') = 0
    ALTER ROLE db_owner ADD MEMBER [$(AppLogin)];
GO
