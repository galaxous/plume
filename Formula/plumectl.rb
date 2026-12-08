# typed: false
# frozen_string_literal: true

# Homebrew formula for Plume CLI (plumectl).
# Install (from this repo):
#   brew install --formula ./packaging/homebrew/plumectl.rb
# Or after publishing a tap (see docs/operations/release.md):
#   brew tap galaxous/plume
#   brew install plumectl
#
# On each GitHub release, Manual Release CI runs packaging/homebrew/sync-release-version.sh
# (VERSION + version/url). sha256 stays :no_check or is bumped on main after the tag freezes.

# Plume Laravel ops CLI — installs plumectl (+ plume alias).
class Plumectl < Formula
  desc "Plume — Laravel local ops CLI (native / docker-lite / laradock-bridge)"
  homepage "https://github.com/galaxous/plume"
  url "https://github.com/galaxous/plume/archive/refs/tags/v0.5.1.tar.gz"
  version "0.5.1"
  # Replace with real digest after the first GitHub Release exists:
  #   curl -sL "https://github.com/galaxous/plume/archive/refs/tags/v0.3.0.tar.gz" | shasum -a 256
  sha256 "01278111caba13940b798c6745b91cf85368942e37453214300cf4b6553921a3"
  license "MIT"
  head "https://github.com/galaxous/plume.git", branch: "main"

  def install
    # Install only runtime payload (skip tests/, docs/, implementation/) so symlink resolve works.
    libexec.install "bin", "lib", "templates", "VERSION", "LICENSE", "README.md"
    libexec.install ".env.example" if File.exist?(".env.example")
    bin.install_symlink libexec/"bin/plumectl"
    bin.install_symlink libexec/"bin/plumectl" => "plume"
    man1.install "packaging/man/plumectl.1" if File.exist?("packaging/man/plumectl.1")
    generate_completions_from_executable(bin/"plumectl", "completion")
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/plumectl version")
    assert_match "complete -F _plumectl_completions", shell_output("#{bin}/plumectl completion bash")
  end
end
