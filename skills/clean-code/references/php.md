# PHP

Read the version from the `require` section of `composer.json` or `php --version`, and use only syntax that version has.

## Pitfalls

- Start every file with `declare(strict_types=1);` right after the opening tag. Without it PHP converts scalar arguments silently, so `"5"` becomes `5` and `true` becomes `1`.
- Type every parameter, return value and property. Write a nullable type as `?T` and put `null` last in a union. A parameter with a `null` default also needs `?T`, because the implicit form `T $x = null` is deprecated since PHP 8.4.
- Avoid what PHP 8.5 deprecates, namely the cast names `(integer)`, `(boolean)`, `(double)` and `(binary)`, the backtick operator and `null` as an array offset. Write `(int)`, `(bool)`, `(float)`, `(string)` and `shell_exec()`.
- Declare the visibility of every property, method and constant, in place of `var` or an underscore prefix for private members.
- Compare with `===` and `!==`, and pass `true` as the third argument of `in_array` and `array_search`, because loose comparison converts types.
- Build SQL with PDO prepared statements and bound parameters, and keep the default error mode, which throws exceptions since PHP 8.0.
- Hash passwords with `password_hash`, check them with `password_verify`, and escape output with `htmlspecialchars` at the point of output.
- Use the `mb_*` functions for text that may hold non-ASCII characters, and `utf8mb4` in MySQL.
- Handle errors explicitly in place of `@`, and use arrays or objects in place of `extract`, `eval` and variable variables.
- Pass dependencies through the constructor in place of the container, so the class shows what it needs.

## Composer

Keep `composer.lock` in version control. CI runs `composer install`, and a deploy runs `composer install --no-dev --optimize-autoloader`. `composer update` changes versions, so keep it for a deliberate upgrade.

## Tools

When the project defines none, format to PER Coding Style with `php-cs-fixer` and its `@PER-CS` rule set, because `phpcs` ships no PER standard. Analyse new code with `phpstan` at `--level max`, or with `psalm`, and keep a baseline for the errors existing code already has. Check syntax with `php -l` and test with `phpunit` or `pest`.
